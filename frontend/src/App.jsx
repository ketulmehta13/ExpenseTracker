import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { useTheme } from './lib/theme';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PlanProvider } from './context/PlanContext';
import ErrorBoundary from './components/ErrorBoundary';
import ServiceStatus from './components/ServiceStatus';
import { BILLING_ENABLED } from './lib/features';

// The landing page loads with the app; every other page is its own chunk, fetched on first visit
import Home from './pages/Home';
const MainLayout = lazy(() => import('./layouts/MainLayout'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Transactions = lazy(() => import('./pages/Transactions'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Profile = lazy(() => import('./pages/Profile'));
const Categories = lazy(() => import('./pages/Categories'));
const Upgrade = lazy(() => import('./pages/Upgrade'));
const Budgets = lazy(() => import('./pages/Budgets'));
const Recurring = lazy(() => import('./pages/Recurring'));
const Goals = lazy(() => import('./pages/Goals'));
const Accounts = lazy(() => import('./pages/Accounts'));
const NotFound = lazy(() => import('./pages/NotFound'));

// AuthProvider shows a splash until the session is restored, so `user` is settled here
const ProtectedRoute = ({ children }) => {
    const { user } = useAuth();
    return user ? children : <Navigate to="/login" replace />;
};

function AppRoutes() {
    return (
        <Suspense fallback={<div className="min-h-screen" />}>
        <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            <Route
                path="/dashboard"
                element={
                    <ProtectedRoute>
                        <MainLayout />
                    </ProtectedRoute>
                }
            >
                <Route index element={<Dashboard />} />
                <Route path="transactions" element={<Transactions />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="categories" element={<Categories />} />
                <Route path="budgets" element={<Budgets />} />
                <Route path="recurring" element={<Recurring />} />
                <Route path="goals" element={<Goals />} />
                <Route path="accounts" element={<Accounts />} />
                <Route path="settings" element={<Profile />} />
                <Route path="upgrade" element={BILLING_ENABLED ? <Upgrade /> : <Navigate to="/dashboard" replace />} />
                <Route path="profile" element={<Navigate to="/dashboard/settings" replace />} />
            </Route>

            {/* 404 */}
            <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
    );
}

function App() {
    const theme = useTheme();
    return (
        <ErrorBoundary>
            {/* Mounted once at the root so toasts work on every page, including the auth pages */}
            <Toaster
                position="top-right"
                theme={theme}
                toastOptions={{
                    classNames: {
                        toast: 'surface-float !bg-card !border-border !text-foreground animate-in-up',
                        description: '!text-muted-foreground',
                        success: '[&_[data-icon]]:text-success',
                        error: '[&_[data-icon]]:text-danger',
                        warning: '[&_[data-icon]]:text-warning',
                        info: '[&_[data-icon]]:text-primary',
                    },
                }}
            />
            {/* Explains a paused or unreachable database instead of leaving pages empty */}
            <ServiceStatus />
            <AuthProvider>
                <PlanProvider>
                    <Router>
                        <AppRoutes />
                    </Router>
                </PlanProvider>
            </AuthProvider>
        </ErrorBoundary>
    );
}

export default App;

