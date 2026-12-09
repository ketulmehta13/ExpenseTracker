import React, { useEffect, useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { getAuthErrorMessage } from '../lib/authErrors';
import AuthShell from '../components/auth/AuthShell';
import EmailCodeForm from '../components/auth/EmailCodeForm';
import GoogleButton from '../components/auth/GoogleButton';

/** An error Supabase sent back after Google sign-in (in the URL's query or #fragment), if any. */
const takeRedirectError = () => {
    const params = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const message = params.get('error_description') || fragment.get('error_description');
    if (message) window.history.replaceState(null, '', window.location.pathname); // show it once
    return message;
};

const Login = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    // Set when the account exists but its email was never confirmed: a code was sent to it
    const [confirmEmail, setConfirmEmail] = useState('');
    const { user, login, resendEmailCode } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        const message = takeRedirectError();
        if (message) toast.error(getAuthErrorMessage({ message }, "Google sign-in didn't work. Please try again."));
    }, []);

    // Signed in already, or just back from Google with a session
    if (user) return <Navigate to="/dashboard" replace />;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        try {
            await login(email, password);
            toast.success('Welcome back! 👋');
            navigate('/dashboard');
        } catch (err) {
            if (/email not confirmed/i.test(err?.message || '')) {
                // Send a fresh code and ask for it here, instead of a dead end
                try {
                    await resendEmailCode(email);
                } catch (resendErr) {
                    // Usually "wait a minute": an earlier code may still be in the inbox
                    toast.info(getAuthErrorMessage(resendErr, "Couldn't send a new code yet."));
                }
                setConfirmEmail(email.trim().toLowerCase());
            } else {
                toast.error(getAuthErrorMessage(err, 'Invalid email or password'));
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthShell>

                {confirmEmail ? (
                    <EmailCodeForm
                        email={confirmEmail}
                        onVerified={() => {
                            toast.success('Email confirmed. Welcome! 👋');
                            navigate('/dashboard');
                        }}
                        onBack={() => setConfirmEmail('')}
                        backLabel="Back to sign in"
                    />
                ) : (
                <div className="w-full max-w-sm">
                    <div className="mb-7">
                        <h2 className="font-display text-3xl font-bold text-foreground">Welcome back</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Sign in to your account to continue
                        </p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                        {/* Email */}
                        <div>
                            <label htmlFor="email" className="block text-sm font-medium text-foreground mb-1.5">
                                Email address
                            </label>
                            <input
                                id="email"
                                type="email"
                                required
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="you@example.com"
                                className="w-full rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring transition shadow-sm"
                            />
                        </div>

                        {/* Password */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label htmlFor="password" className="block text-sm font-medium text-foreground">
                                    Password
                                </label>
                                <Link
                                    to="/forgot-password"
                                    className="text-xs text-primary hover:text-primary/80 font-semibold transition-colors"
                                >
                                    Forgot password?
                                </Link>
                            </div>
                            <div className="relative">
                                <input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    required
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Enter your password"
                                    className="w-full rounded-xl border border-border bg-card px-4 py-3 pr-12 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring transition shadow-sm"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    tabIndex={-1}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1"
                                >
                                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                </button>
                            </div>
                        </div>

                        {/* Submit button */}
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="mt-2 w-full flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/25 transition hover:opacity-95 active:scale-[.98] disabled:opacity-60"
                        >
                            {isLoading && <Loader2 size={16} className="animate-spin" />}
                            {isLoading ? 'Signing in…' : 'Sign in'}
                        </button>
                    </form>

                    <GoogleButton />

                    <p className="mt-6 text-center text-sm text-muted-foreground">
                        Don't have an account?{' '}
                        <Link to="/register" className="font-semibold text-primary hover:underline transition-colors">
                            Create one
                        </Link>
                    </p>
                </div>
                )}
        </AuthShell>
    );
};

export default Login;
