// src/App.js
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useIsMobile } from './hooks/useIsMobile';
import { DesktopLayout } from './components/layout/DesktopLayout';
import { MobileLayout } from './components/layout/MobileLayout';
import { OnboardingPage } from './components/auth/OnboardingPage';
import { ResetPasswordPage } from './components/auth/ResetPasswordPage';
import { ProfilePage } from './components/auth/ProfilePage';
import { SettingsPage } from './components/settings/SettingsPage';
import { Login } from './components/auth/Login';
import { Register } from './components/auth/Register';
import { Dashboard } from './components/dashboard/Dashboard';
import { ActivityPage } from './components/dashboard/ActivityPage';
import { GroupsPage } from './components/groups/GroupsPage';
import { GroupDetail } from './components/groups/GroupDetail';
import { AddExpense } from './components/expenses/AddExpense';
import { ExpenseDetail } from './components/expenses/ExpenseDetail';
import { FriendsPage } from './components/friends/FriendsPage';
import { FriendDetailPage } from './pages/FriendDetailPage';
import { InvitePage } from './pages/InvitePage';
import { SettlementRequestsPage } from './pages/SettlementRequestsPage';
import { NotificationsPage } from './components/notifications/NotificationsPage';
import { Spinner } from './components/common/UI';
import './styles/globals.css';

const ProtectedRoute = ({ children }) => {
  const { currentUser, loading } = useAuth();
  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
      <Spinner size={40} color="var(--primary)" />
    </div>
  );
  return currentUser ? children : <Navigate to="/" replace />;
};

const PublicRoute = ({ children }) => {
  const { currentUser, loading } = useAuth();
  if (loading) return null;
  return currentUser ? <Navigate to="/dashboard" replace /> : children;
};

const AppContent = ({ children }) => {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <MobileLayout>{children}</MobileLayout>;
  }

  return <DesktopLayout>{children}</DesktopLayout>;
};

function AppRoutes() {
  return (
    <Routes>
      {/* Canonical auth entry — Login is the primary landing page */}
      <Route path="/" element={<PublicRoute><Login /></PublicRoute>} />
      <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
      <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
      {/* Invite page is public (shows preview) but also works when authenticated */}
      <Route path="/invite/:token" element={<InvitePage />} />
      <Route path="/reset" element={<PublicRoute><ResetPasswordPage /></PublicRoute>} />
      <Route path="/forgot-password" element={<PublicRoute><ResetPasswordPage /></PublicRoute>} />
      <Route path="/onboarding" element={<ProtectedRoute><OnboardingPage /></ProtectedRoute>} />
      <Route path="/*" element={
        <ProtectedRoute>
          <AppContent>
            <Routes>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/groups" element={<GroupsPage />} />
              <Route path="/groups/:groupId" element={<GroupDetail />} />
              <Route path="/expenses/new" element={<AddExpense />} />
              <Route path="/expenses/:expenseId" element={<ExpenseDetail />} />
              <Route path="/friends" element={<FriendsPage />} />
              <Route path="/friends/:id" element={<FriendDetailPage />} />
              <Route path="/settlement-requests" element={<SettlementRequestsPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/activity" element={<ActivityPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </AppContent>
        </ProtectedRoute>
      } />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: 'var(--surface)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              fontFamily: 'var(--font)',
              fontSize: '14px',
            },
            success: { iconTheme: { primary: 'var(--primary)', secondary: '#fff' } },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  );
}

