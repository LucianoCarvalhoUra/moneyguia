﻿﻿﻿import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect, useRef } from "react";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { FinanceProvider } from "@/contexts/FinanceContext";
import { IncomeProvider } from "@/contexts/IncomeContext";
import { GoalsProvider } from "@/contexts/GoalsContext";
import { MaintenanceProvider } from "@/contexts/MaintenanceContext";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import Layout from "@/components/layout/Layout";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Expenses from "./pages/Expenses";
import Incomes from "./pages/Incomes";
import Accounts from "./pages/Accounts";
import InvoiceReconciliation from "./pages/InvoiceReconciliation";
import Reconciliation from "./pages/Reconciliation";
import Reports from "./pages/Reports";
import Receipts from "./pages/Receipts";
import Settings from "./pages/Settings";
import Goals from "./pages/Goals";
import Maintenances from "./pages/Maintenances";
import LandingPage from "./pages/LandingPage";
import Planos from "./pages/Planos";
import Checkout from "./pages/Checkout";
import NotFound from "./pages/NotFound";
import ResetPassword from "./pages/ResetPassword";
import MySubscription from "./pages/MySubscription";
import Admin from "./pages/Admin";
import AdminCsat from "@/pages/AdminCsat";
import AdminPrices from "./pages/AdminPrices";
import AdminCoupons from "./pages/AdminCoupons";
import TermsOfUse from "./pages/TermsOfUse";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import ForcePasswordChange from "./pages/ForcePasswordChange";
import { APP_VERSION } from "@/config/version";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({
  children,
  requiredFeature,
}: {
  children: React.ReactNode;
  requiredFeature?: "ai_classification" | "advanced_reports" | "extra_control";
}) {
  const { isAuthenticated, isLoading, mustChangePassword, subscriptionStatus, hasFeatureAccess } = useAuth();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500 shadow-sm">
          Carregando sessão...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  if (mustChangePassword) {
    return <Navigate to="/force-password-change" replace />;
  }

  // Free and trial users can access core pages; inactive subscriptions remain blocked.
  if (subscriptionStatus !== 'active' && subscriptionStatus !== 'trial') {
    return <Navigate to="/planos" replace />;
  }

  if (requiredFeature && !hasFeatureAccess(requiredFeature)) {
    return <Navigate to={`/planos?reason=upgrade_required&feature=${requiredFeature}`} replace />;
  }

  return <Layout>{children}</Layout>;
}

function AuthRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, mustChangePassword } = useAuth();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500 shadow-sm">
          Carregando autenticação...
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={mustChangePassword ? "/force-password-change" : "/dashboard"} replace />;
  }

  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, mustChangePassword, isAdmin, isRoleLoading } = useAuth();

  if (isLoading || isRoleLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground shadow-sm">
          Carregando permissões...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  if (mustChangePassword) {
    return <Navigate to="/force-password-change" replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Layout>{children}</Layout>;
}

const AppRoutes = () => (
  <Routes>
    <Route path="/auth" element={<AuthRoute><Auth /></AuthRoute>} />
    <Route path="/login" element={<AuthRoute><Auth /></AuthRoute>} />
    <Route path="/force-password-change" element={<ForcePasswordChange />} />
    <Route path="/" element={<LandingPage />} />
    <Route path="/home" element={<LandingPage />} />
    <Route path="/planos" element={<Planos />} />
    <Route path="/plans" element={<Navigate to="/planos" replace />} />
    <Route path="/terms" element={<TermsOfUse />} />
    <Route path="/privacy" element={<PrivacyPolicy />} />
    <Route path="/checkout" element={<Checkout />} />
    <Route path="/dashboard" element={<ProtectedRoute><Index /></ProtectedRoute>} />
    <Route path="/expenses" element={<ProtectedRoute><Expenses /></ProtectedRoute>} />
    <Route path="/maintenances" element={<ProtectedRoute><Maintenances /></ProtectedRoute>} />
    <Route path="/incomes" element={<ProtectedRoute><Incomes /></ProtectedRoute>} />
    <Route path="/accounts" element={<ProtectedRoute><Accounts /></ProtectedRoute>} />
    <Route path="/reconciliation" element={<ProtectedRoute><InvoiceReconciliation /></ProtectedRoute>} />
    <Route path="/conciliacao" element={<ProtectedRoute><Reconciliation /></ProtectedRoute>} />
    <Route path="/reports" element={<ProtectedRoute requiredFeature="advanced_reports"><Reports /></ProtectedRoute>} />
    <Route path="/receipts" element={<ProtectedRoute><Receipts /></ProtectedRoute>} />
    <Route path="/goals" element={<ProtectedRoute><Goals /></ProtectedRoute>} />
    <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
    <Route path="/subscription" element={<ProtectedRoute><MySubscription /></ProtectedRoute>} />
    <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
    <Route path="/admin/prices" element={<AdminRoute><AdminPrices /></AdminRoute>} />
    <Route path="/admin/csat" element={<AdminRoute><AdminCsat /></AdminRoute>} />
    <Route path="/admin/coupons" element={<AdminRoute><AdminCoupons /></AdminRoute>} />
    <Route path="/reset-password" element={<ResetPassword />} />
    <Route path="*" element={<NotFound />} />
  </Routes>
);

const AppRouter = window.location.protocol === "file:" ? HashRouter : BrowserRouter;

const App = () => {
  const hasLoggedVersion = useRef(false);

  useEffect(() => {
    if (hasLoggedVersion.current) return;
    hasLoggedVersion.current = true;
    console.log(`%c 🚀 SmartBudget v${APP_VERSION} ativo`, "color:#059669;font-weight:700;");
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="min-h-screen bg-background text-foreground">
          <Toaster />
          <Sonner
            richColors
            position="bottom-right"
            toastOptions={{
              classNames: {
                toast: 'group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg',
                description: 'group-[.toast]:text-muted-foreground',
                actionButton: 'group-[.toast]:bg-primary group-[.toast]:text-primary-foreground',
                cancelButton: 'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground',
              },
            }}
          />
          <AppRouter>
            <AuthProvider>
              <FinanceProvider>
                <IncomeProvider>
                  <MaintenanceProvider>
                    <GoalsProvider>
                      <AppRoutes />
                    </GoalsProvider>
                  </MaintenanceProvider>
                </IncomeProvider>
              </FinanceProvider>
            </AuthProvider>
          </AppRouter>
        </div>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
