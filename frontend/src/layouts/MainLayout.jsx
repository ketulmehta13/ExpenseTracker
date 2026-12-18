import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { Outlet, NavLink, useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import {
    LayoutDashboard,
    ReceiptText,
    BarChart3,
    Tag,
    Settings,
    LogOut,
    X,
    Plus,
    ChevronDown,
    User,
    Crown,
    PiggyBank,
    CalendarClock,
    Target,
    Wallet,
    Search,
    Moon,
    Sun,
    ScanLine,
} from 'lucide-react';
import logoIcon from '../assets/logo-icon.webp';
import { cn } from '../lib/utils';
import { toast } from 'sonner';
import TransactionModal from '../components/TransactionModal';
import { SkeletonDashboard } from '../components/ui/Skeleton';
import PlanBadge from '../components/PlanBadge';
import { useAutoLogout } from '../hooks/useAutoLogout';
// CHATBOT (disabled): import ChatbotPanel from '../components/ChatbotPanel';
import ReceiptScanModal from '../components/ReceiptScanModal';
import { ML_ENABLED } from '../lib/features';
import { wakeMlService } from '../services/mlService';
import { runDueRules } from '../services/planning';
import { getProfile } from '../services/api';
import { toggleTheme, useTheme } from '../lib/theme';
import { openReceiptScanner } from '../lib/receipts';
import CommandPalette from '../components/CommandPalette';
import Onboarding from '../components/Onboarding';

const navGroups = [
    {
        label: null,
        items: [
            { path: '/dashboard', name: 'Dashboard', icon: LayoutDashboard, end: true },
            { path: '/dashboard/transactions', name: 'Transactions', icon: ReceiptText },
            { path: '/dashboard/analytics', name: 'Reports', icon: BarChart3 },
        ],
    },
    {
        label: 'Plan',
        items: [
            { path: '/dashboard/budgets', name: 'Budgets', icon: PiggyBank },
            { path: '/dashboard/recurring', name: 'Recurring', icon: CalendarClock },
            { path: '/dashboard/goals', name: 'Goals', icon: Target },
            { path: '/dashboard/accounts', name: 'Accounts', icon: Wallet },
        ],
    },
    {
        label: 'Manage',
        items: [
            { path: '/dashboard/categories', name: 'Categories', icon: Tag },
            { path: '/dashboard/settings', name: 'Settings', icon: Settings },
        ],
    },
];

// Phone tab bar: two tabs, the raised "+" in the middle, two tabs
const bottomTabs = [
    { path: '/dashboard', name: 'Home', icon: LayoutDashboard, end: true },
    { path: '/dashboard/transactions', name: 'Transactions', icon: ReceiptText },
    null,
    { path: '/dashboard/budgets', name: 'Budgets', icon: PiggyBank },
    { path: '/dashboard/settings', name: 'Settings', icon: Settings },
];

const MainLayout = () => {
    const { logout, user } = useAuth();
    const { billingEnabled, isPro, isTrialing, isPastDue } = usePlan();
    const navigate = useNavigate();
    const isUpgradePage = useLocation().pathname === '/dashboard/upgrade';
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const [txModal, setTxModal] = useState({ open: false, type: 'EXPENSE', transaction: null });
    // One bill scanner for the whole app: any page opens it with the 'open-receipt-scan' event
    const [scanOpen, setScanOpen] = useState(false);
    useEffect(() => {
        const open = () => setScanOpen(true);
        window.addEventListener('open-receipt-scan', open);
        return () => window.removeEventListener('open-receipt-scan', open);
    }, []);
    // Wake the free-plan ML server now, so the assistant and the bill scanner answer quickly later
    useEffect(() => { if (ML_ENABLED) wakeMlService(); }, []);
    // Add any recurring transactions that came due since the last visit (idempotent on the server;
    // silently skipped until the planning migration has run)
    useEffect(() => { runDueRules().catch(() => {}); }, []);
    const theme = useTheme();
    const dropdownRef = useRef(null);
    const triggerRef = useRef(null);

    // Auto logout after 15 minutes of inactivity (with a 60-second warning toast), or after
    // 5 minutes with the app in the background: minimised, another app opened, the phone locked
    useAutoLogout({
        timeoutMinutes: 15,
        hiddenTimeoutMinutes: 5,
        signedInAt: user?.last_sign_in_at,
        warnBeforeMs: 60000,
        onWarn: () => {
            toast.warning("You'll be logged out soon due to inactivity", {
                duration: 10000,
            });
        },
        onLogout: async () => {
            // Local scope: an idle browser must not sign the user out on their other devices
            try { await logout({ scope: 'local' }); } catch {/* ignore */ }
            toast.info("You've been logged out due to inactivity.");
            navigate('/login');
        },
    });

    // The profile's first name wins over the sign-up username; older accounts only have it there
    const [profileName, setProfileName] = useState('');
    const userId = user?.id;
    useEffect(() => {
        if (!userId) return;
        let alive = true;
        getProfile(userId)
            .then((p) => { if (alive) setProfileName(p?.first_name?.trim() || ''); })
            .catch(() => {/* fall back to the auth metadata */});
        return () => { alive = false; };
    }, [userId]);

    // Close dropdown on Escape key
    useEffect(() => {
        if (!userMenuOpen) return;
        const handler = (e) => {
            if (e.key === 'Escape') setUserMenuOpen(false);
        };
        document.addEventListener('keydown', handler);
        return () => document.removeEventListener('keydown', handler);
    }, [userMenuOpen]);

    // Close dropdown on outside click
    useEffect(() => {
        if (!userMenuOpen) return;
        const handler = (e) => {
            if (
                dropdownRef.current && !dropdownRef.current.contains(e.target) &&
                triggerRef.current && !triggerRef.current.contains(e.target)
            ) {
                setUserMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [userMenuOpen]);

    const handleLogout = async () => {
        setUserMenuOpen(false);
        try {
            await logout();
        } catch (err) {
            console.error('Logout error:', err);
        }
        navigate('/login');
    };

    const openAddModal = useCallback((type = 'EXPENSE') => {
        setTxModal({ open: true, type, transaction: null });
        setSidebarOpen(false);
        setUserMenuOpen(false);
    }, []);

    const displayName =
        user?.user_metadata?.first_name ||
        profileName ||
        user?.user_metadata?.username ||
        user?.email?.split('@')[0] ||
        'User';

    const initials = displayName.slice(0, 2).toUpperCase();

    return (
        <div className="flex h-screen w-full bg-background text-foreground">
            {/* ───── MOBILE OVERLAY ───── */}
            {sidebarOpen && (
                <div
                    className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-sm lg:hidden"
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            {/* ───── SIDEBAR ───── */}
            <aside
                className={cn(
                    'fixed inset-y-0 left-0 z-50 w-64 flex flex-col bg-card border-r border-border transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0 shadow-sm lg:shadow-none flex-shrink-0',
                    sidebarOpen ? 'translate-x-0' : '-translate-x-full'
                )}
            >
                {/* Brand Logo */}
                <div className="flex h-16 items-center gap-3 px-5 border-b border-border flex-shrink-0 bg-card">
                    <img
                        src={logoIcon}
                        alt="Expense Tracker"
                        className="h-8 w-8 rounded-lg object-contain shadow-sm shadow-primary/20"
                    />
                    <div className="flex flex-col">
                        <span className="font-display text-base font-bold text-foreground leading-tight">
                            Expense Tracker
                        </span>
                        <span className="text-[10px] font-semibold text-primary uppercase tracking-wider">
                            Personal Finance
                        </span>
                    </div>
                    <button
                        onClick={() => setSidebarOpen(false)}
                        className="ml-auto lg:hidden text-muted-foreground hover:text-foreground transition-colors p-1"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Navigation Links */}
                <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
                    {navGroups.map((group) => (
                        <div key={group.label || 'main'} className="space-y-1">
                            {group.label && (
                                <p className="px-3.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{group.label}</p>
                            )}
                            {group.items.map((item) => (
                                <NavLink
                                    key={item.path}
                                    to={item.path}
                                    end={item.end}
                                    onClick={() => setSidebarOpen(false)}
                                    className={({ isActive }) =>
                                        cn(
                                            'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all group',
                                            isActive
                                                ? 'bg-primary/10 text-primary font-semibold border-l-4 border-primary pl-[10px]'
                                                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                                        )
                                    }
                                >
                                    {({ isActive }) => (
                                        <>
                                            <item.icon
                                                size={18}
                                                className={cn(isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')}
                                            />
                                            <span>{item.name}</span>
                                        </>
                                    )}
                                </NavLink>
                            ))}
                        </div>
                    ))}

                    {/* Pro Upgrade Sidebar CTA (for free users; redundant on the upgrade page itself) */}
                    {!isPro && !isUpgradePage && (
                        <div className="pt-4 px-1">
                            <div className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-3.5 space-y-2.5">
                                <div className="flex items-center gap-1.5 text-primary text-xs font-bold">
                                    <Crown size={14} />
                                    <span>Upgrade to Pro</span>
                                </div>
                                <p className="text-[11px] text-muted-foreground leading-tight">
                                    Unlock unlimited history and CSV/PDF exports with a 7-day free trial.
                                </p>
                                <button
                                    onClick={() => { setSidebarOpen(false); navigate('/dashboard/upgrade'); }}
                                    className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold shadow-xs hover:opacity-90 transition active:scale-95"
                                >
                                    <span>Start Free Trial</span>
                                </button>
                            </div>
                        </div>
                    )}
                </nav>
            </aside>

            {/* ───── MAIN CONTENT WRAPPER ───── */}
            <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
                {/* Header Top Bar — NO overflow:hidden, NO backdrop-filter (prevents dropdown clipping) */}
                <header className="flex h-16 flex-shrink-0 items-center gap-3 px-4 lg:px-8 border-b border-border bg-card">
                    {/* Hamburger (mobile) */}
                    <button
                        className="lg:hidden flex items-center justify-center h-9 w-9 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors border border-border"
                        onClick={() => setSidebarOpen(true)}
                        aria-label="Open menu"
                    >
                        <svg viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                            <path fillRule="evenodd" d="M3 5h14a1 1 0 010 2H3a1 1 0 010-2zm0 4h14a1 1 0 010 2H3a1 1 0 010-2zm0 4h14a1 1 0 010 2H3a1 1 0 010-2z" clipRule="evenodd" />
                        </svg>
                    </button>

                    {/* Mobile Brand */}
                    <Link to="/dashboard" className="lg:hidden flex items-center gap-2">
                        <img src={logoIcon} alt="Expense Tracker" className="h-7 w-7 rounded-lg object-contain shadow-sm" />
                        <span className="font-display text-base font-bold text-foreground max-[400px]:hidden">Expense Tracker</span>
                    </Link>

                    <div className="flex-1" />

                    {/* Search / command palette (Ctrl+K) */}
                    <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}
                        aria-label="Search and commands"
                        className="flex h-10 items-center gap-2 rounded-xl border border-border px-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors lg:w-56"
                    >
                        <Search size={16} />
                        <span className="hidden lg:inline">Search or jump to…</span>
                    </button>
                    <button
                        type="button"
                        onClick={toggleTheme}
                        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                        title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                    </button>
                    {/* Desktop quick actions: scan a bill (when the ML service is set up) and add */}
                    {ML_ENABLED && (
                        <button
                            type="button"
                            onClick={openReceiptScanner}
                            className="hidden lg:flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted transition-colors"
                        >
                            <ScanLine size={16} className="text-primary" /> Scan bill
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => openAddModal('EXPENSE')}
                        className="hidden lg:flex h-10 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover transition-colors"
                    >
                        <Plus size={16} /> Add
                    </button>

                    {/* The plan shows in the user menu; the header only flags a failed payment */}
                    {isPastDue && (
                        <Link to="/dashboard/settings#billing" className="hidden sm:block mr-2">
                            <PlanBadge />
                        </Link>
                    )}

                    {/* ── Profile Dropdown Trigger ── */}
                    <div className="relative" ref={triggerRef}>
                        <button
                            id="user-menu-btn"
                            aria-haspopup="true"
                            aria-expanded={userMenuOpen}
                            onClick={() => setUserMenuOpen((v) => !v)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 hover:bg-muted transition-colors border border-transparent hover:border-border"
                        >
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold shadow-sm">
                                {initials}
                            </div>
                            <div className="hidden sm:flex flex-col text-left">
                                <span className="text-sm font-semibold text-foreground max-w-[120px] truncate leading-tight">
                                    {displayName}
                                </span>
                                {billingEnabled && (
                                    <span className="text-[10px] text-muted-foreground leading-none">
                                        {isPro ? (isTrialing ? 'Pro Trial' : 'Pro Member') : 'Free Plan'}
                                    </span>
                                )}
                            </div>
                            <ChevronDown
                                size={14}
                                className={cn('text-muted-foreground hidden sm:block transition-transform duration-200', userMenuOpen && 'rotate-180')}
                            />
                        </button>

                        {/* Dropdown panel — uses fixed positioning to escape any parent stacking context */}
                        {userMenuOpen && (
                            <div
                                ref={dropdownRef}
                                className="absolute right-0 top-[calc(100%+8px)] z-[9999] w-56 rounded-2xl bg-card border border-border shadow-2xl overflow-hidden"
                                style={{ isolation: 'isolate' }}
                            >
                                {/* User info */}
                                <div className="px-4 py-3 border-b border-border bg-muted/30">
                                    <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Signed in as</p>
                                    <p className="text-sm font-semibold text-foreground truncate mt-0.5">{user?.email}</p>
                                </div>

                                <div className="p-1.5 space-y-0.5">
                                    <Link
                                        to="/dashboard/settings"
                                        onClick={() => setUserMenuOpen(false)}
                                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors"
                                    >
                                        <User size={16} className="text-primary flex-shrink-0" />
                                        Profile & Settings
                                    </Link>

                                    {!billingEnabled ? null : !isPro ? (
                                        <Link
                                            to="/dashboard/upgrade"
                                            onClick={() => setUserMenuOpen(false)}
                                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-primary hover:bg-primary/10 transition-colors"
                                        >
                                            <Crown size={16} className="text-primary flex-shrink-0" />
                                            Upgrade to Pro
                                        </Link>
                                    ) : (
                                        <Link
                                            to="/dashboard/settings#billing"
                                            onClick={() => setUserMenuOpen(false)}
                                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-muted-foreground hover:bg-muted transition-colors"
                                        >
                                            <Crown size={16} className="text-amber-500 flex-shrink-0" />
                                            Manage Subscription
                                        </Link>
                                    )}

                                    <button
                                        onClick={handleLogout}
                                        className="flex w-full items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors"
                                    >
                                        <LogOut size={16} className="flex-shrink-0" />
                                        Logout
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </header>

                {/* Page Content Viewport */}
                <div className="flex-1 overflow-x-hidden overflow-y-auto p-4 md:p-6 lg:p-8 pb-24 lg:pb-8">
                    <Suspense fallback={<SkeletonDashboard />}>
                        <Outlet />
                    </Suspense>
                </div>

                {/* ───── MOBILE BOTTOM TAB BAR ───── */}
                <nav aria-label="Tabs" className="lg:hidden fixed bottom-0 inset-x-0 z-30 flex h-16 items-stretch bg-card/95 backdrop-blur-md border-t border-border shadow-lg pb-[env(safe-area-inset-bottom)]">
                    {bottomTabs.map((tab) => tab === null ? (
                        /* Floating add button */
                        <div key="add" className="flex flex-1 items-start justify-center">
                            <button
                                type="button"
                                onClick={() => openAddModal('EXPENSE')}
                                aria-label="Add transaction"
                                className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 ring-4 ring-background transition-transform active:scale-95"
                            >
                                <Plus size={24} />
                            </button>
                        </div>
                    ) : (
                        <NavLink
                            key={tab.path}
                            to={tab.path}
                            end={tab.end}
                            className={({ isActive }) =>
                                cn(
                                    'flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors pt-1',
                                    isActive
                                        ? 'text-primary'
                                        : 'text-muted-foreground hover:text-foreground'
                                )
                            }
                        >
                            {({ isActive }) => (
                                <>
                                    <div className={cn(
                                        'flex h-7 w-10 items-center justify-center rounded-xl transition-all',
                                        isActive ? 'bg-primary/15' : ''
                                    )}>
                                        <tab.icon size={19} />
                                    </div>
                                    <span>{tab.name}</span>
                                </>
                            )}
                        </NavLink>
                    ))}
                </nav>
            </div>

            {/* ───── ASSISTANT (ML service) ───── */}
            {/* CHATBOT (disabled): {ML_ENABLED && <ChatbotPanel />} */}
            {ML_ENABLED && <ReceiptScanModal isOpen={scanOpen} onClose={() => setScanOpen(false)} />}

            <CommandPalette onAdd={openAddModal} onScan={openReceiptScanner} />
            <Onboarding onAdd={openAddModal} />

            {/* ───── TRANSACTION MODAL ───── */}
            <TransactionModal
                isOpen={txModal.open}
                defaultType={txModal.type}
                transaction={txModal.transaction}
                onClose={() => setTxModal({ open: false, type: 'EXPENSE', transaction: null })}
                onSuccess={() => {
                    window.dispatchEvent(new CustomEvent('transaction-updated'));
                }}
            />
        </div>
    );
};

export default MainLayout;
