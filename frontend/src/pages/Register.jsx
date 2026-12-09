import React, { useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { checkUsernameAvailable } from '../services/api';
import { getAuthErrorMessage } from '../lib/authErrors';
import AuthShell from '../components/auth/AuthShell';
import EmailCodeForm from '../components/auth/EmailCodeForm';
import GoogleButton from '../components/auth/GoogleButton';

const passwordStrength = (pwd) => {
    if (pwd.length < 6) return { score: 0, label: 'Too short', color: 'bg-destructive' };
    if (pwd.length < 8) return { score: 1, label: 'Weak', color: 'bg-amber-500' };
    const hasUpper = /[A-Z]/.test(pwd);
    const hasNumber = /[0-9]/.test(pwd);
    const hasSpecial = /[^A-Za-z0-9]/.test(pwd);
    const score = 1 + (hasUpper ? 1 : 0) + (hasNumber ? 1 : 0) + (hasSpecial ? 1 : 0);
    if (score >= 4) return { score: 3, label: 'Strong', color: 'bg-primary' };
    if (score >= 3) return { score: 2, label: 'Fair', color: 'bg-primary/70' };
    return { score: 1, label: 'Weak', color: 'bg-amber-500' };
};

const Register = () => {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});
    // Set when email confirmation is required: there is no session until the code is entered
    const [confirmationSentTo, setConfirmationSentTo] = useState('');
    const { user, register } = useAuth();
    const navigate = useNavigate();

    const strength = passwordStrength(password);

    const validate = () => {
        const errs = {};
        if (!/^[\w.@+-]{3,20}$/.test(username))
            errs.username = 'Username must be 3-20 chars (letters, numbers, @.+_-)';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
            errs.email = 'Enter a valid email address';
        if (password.length < 6)
            errs.password = 'Password must be at least 6 characters';
        return errs;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const errs = validate();
        if (Object.keys(errs).length) {
            setFieldErrors(errs);
            return;
        }
        setIsLoading(true);
        try {
            if ((await checkUsernameAvailable(username)) === false) {
                setFieldErrors({ username: 'This username is already taken. Please choose another.' });
                return;
            }
            const data = await register(username, email, password);
            if (!data.session) {
                setConfirmationSentTo(email);
                return;
            }
            toast.success('Account created! Welcome aboard 🎉');
            navigate('/dashboard');
        } catch (err) {
            toast.error(getAuthErrorMessage(err, 'Registration failed. Please try again.'));
        } finally {
            setIsLoading(false);
        }
    };

    if (user) return <Navigate to="/dashboard" replace />;

    const field = (key) => ({
        onChange: (e) => {
            setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
            if (key === 'username') setUsername(e.target.value);
            if (key === 'email') setEmail(e.target.value);
            if (key === 'password') setPassword(e.target.value);
        },
        className: `w-full rounded-xl border px-4 py-3 text-sm bg-card text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 transition shadow-sm ${
            fieldErrors[key]
                ? 'border-destructive focus:ring-destructive/30'
                : 'border-border focus:ring-ring/30 focus:border-ring'
        }`,
    });

    return (
        <AuthShell>

                {confirmationSentTo ? (
                    <EmailCodeForm
                        email={confirmationSentTo}
                        onVerified={() => {
                            toast.success('Email confirmed. Welcome aboard 🎉');
                            navigate('/dashboard');
                        }}
                        onBack={() => setConfirmationSentTo('')}
                        backLabel="Use a different email"
                    />
                ) : (
                    <div className="w-full max-w-sm">
                        <div className="mb-7">
                            <h2 className="font-display text-3xl font-bold text-foreground">Create account</h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                                Start tracking your expenses today — it's free.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                            {/* Username */}
                            <div>
                                <label htmlFor="username" className="block text-sm font-medium text-foreground mb-1.5">
                                    Username
                                </label>
                                <input
                                    id="username"
                                    type="text"
                                    required
                                    autoComplete="username"
                                    value={username}
                                    placeholder="Choose a username"
                                    {...field('username')}
                                />
                                {fieldErrors.username && (
                                    <p className="mt-1 text-xs text-destructive">{fieldErrors.username}</p>
                                )}
                            </div>

                            {/* Email */}
                            <div>
                                <label htmlFor="reg-email" className="block text-sm font-medium text-foreground mb-1.5">
                                    Email address
                                </label>
                                <input
                                    id="reg-email"
                                    type="email"
                                    required
                                    autoComplete="email"
                                    value={email}
                                    placeholder="you@example.com"
                                    {...field('email')}
                                />
                                {fieldErrors.email && (
                                    <p className="mt-1 text-xs text-destructive">{fieldErrors.email}</p>
                                )}
                            </div>

                            {/* Password */}
                            <div>
                                <label htmlFor="reg-password" className="block text-sm font-medium text-foreground mb-1.5">
                                    Password
                                </label>
                                <div className="relative">
                                    <input
                                        id="reg-password"
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        autoComplete="new-password"
                                        value={password}
                                        placeholder="Create a password (min. 6 chars)"
                                        {...field('password')}
                                        className={field('password').className + ' pr-12'}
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
                                {/* Strength indicator */}
                                {password.length > 0 && (
                                    <div className="mt-2">
                                        <div className="flex gap-1.5 h-1.5 mb-1">
                                            {[1, 2, 3].map((i) => (
                                                <div
                                                    key={i}
                                                    className={`flex-1 rounded-full transition-all ${i <= strength.score ? strength.color : 'bg-muted'}`}
                                                />
                                            ))}
                                        </div>
                                        <p className="text-xs text-muted-foreground">{strength.label}</p>
                                    </div>
                                )}
                                {fieldErrors.password && (
                                    <p className="mt-1 text-xs text-destructive">{fieldErrors.password}</p>
                                )}
                            </div>

                            <button
                                type="submit"
                                disabled={isLoading}
                                className="mt-2 w-full flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/25 transition hover:opacity-95 active:scale-[.98] disabled:opacity-60"
                            >
                                {isLoading && <Loader2 size={16} className="animate-spin" />}
                                {isLoading ? 'Creating account…' : 'Create account'}
                            </button>
                        </form>

                        <GoogleButton label="Sign up with Google" />

                        <p className="mt-6 text-center text-sm text-muted-foreground">
                            Already have an account?{' '}
                            <Link to="/login" className="font-semibold text-primary hover:underline transition-colors">
                                Sign in
                            </Link>
                        </p>
                    </div>
                )}
        </AuthShell>
    );
};

export default Register;
