// src/App.js
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BottomNav } from './components/common/BottomNav';
import { AuthPage } from './components/auth/AuthPage';
import { ProfilePage } from './components/auth/ProfilePage';
import { Dashboard } from './components/dashboard/Dashboard';
import { ActivityPage } from './components/dashboard/ActivityPage';
import { GroupsPage } from './components/groups/GroupsPage';
import { GroupDetail } from './components/groups/GroupDetail';
import { AddExpense } from './components/expenses/AddExpense';
import { ExpenseDetail } from './components/expenses/ExpenseDetail';
import { FriendsPage } from './components/friends/FriendsPage';
import { FriendDetailPage } from './pages/FriendDetailPage';
import { Spinner } from './components/common/UI';
import './styles/globals.css';

const ProtectedRoute = ({ children }) => {
  const { currentUser, loading } = useAuth();
  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
      <Spinner size={40} color="var(--primary)" />
    </div>
  );
  return currentUser ? children : <Navigate to="/auth" replace />;
};

const PublicRoute = ({ children }) => {
  const { currentUser, loading } = useAuth();
  if (loading) return null;
  return currentUser ? <Navigate to="/dashboard" replace /> : children;
};

const AppLayout = ({ children }) => (
  <div style={{ maxWidth: '480px', margin: '0 auto', minHeight: '100vh', position: 'relative' }}>
    {children}
    <BottomNav />
  </div>
);

function AppRoutes() {
  return (
    <Routes>
      <Route path="/auth" element={<PublicRoute><AuthPage /></PublicRoute>} />
      <Route path="/*" element={
        <ProtectedRoute>
          <AppLayout>
            <Routes>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/groups" element={<GroupsPage />} />
              <Route path="/groups/:groupId" element={<GroupDetail />} />
              <Route path="/expenses/new" element={<AddExpense />} />
              <Route path="/expenses/:expenseId" element={<ExpenseDetail />} />
              <Route path="/friends" element={<FriendsPage />} />
              <Route path="/friends/:id" element={<FriendDetailPage />} />
              <Route path="/activity" element={<ActivityPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </AppLayout>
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
              background: 'var(--bg-card)',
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
