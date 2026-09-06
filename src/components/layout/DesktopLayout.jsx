// src/components/layout/DesktopLayout.jsx
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { logOut } from '../../services/authService';
import { EmailVerificationBanner } from '../common/EmailVerificationBanner';
import { NotificationBell } from '../common/NotificationBell';
import {
  Home, Users, UserCheck, Activity, User, Settings, LogOut,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = [
    { icon: Home, label: 'Home', path: '/dashboard' },
    { icon: Users, label: 'Groups', path: '/groups' },
    { icon: UserCheck, label: 'Friends', path: '/friends' },
    { icon: Activity, label: 'Activity', path: '/activity' },
    { icon: User, label: 'Profile', path: '/profile' },
  ];

  const isActive = (path) => location.pathname === path;

  const handleLogout = async () => {
    try {
      await logOut();
      navigate('/');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const isSettingsActive = isActive('/settings');

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg)' }}>
      {/* SIDEBAR */}
      <div
        style={{
          position: 'fixed',
          left: 0,
          top: 0,
          bottom: 0,
          width: 'var(--sidebar-width)',
          background: 'var(--bg-pure)',
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          padding: '24px 0',
          zIndex: 100,
          boxShadow: '2px 0 12px rgba(0,0,0,0.06)',
        }}
      >
        {/* LOGO SECTION */}
        <div style={{ padding: '0 20px 32px', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img
            src="/img/logo.png"
            alt="SharePay"
            style={{ height: '36px', width: 'auto', objectFit: 'contain' }}
          />
          <div style={{ display: 'none' }}>
            <span style={{ color: '#4CAF50', fontWeight: 800 }}>Share</span>
            <span style={{ color: '#9E9E9E', fontWeight: 700 }}>Pay</span>
          </div>
        </div>

        {/* NAV ITEMS */}
        <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2px', paddingX: '12px' }}>
          {navItems.map(item => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                style={{
                  padding: '12px 20px',
                  marginX: '12px',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  fontSize: '15px',
                  fontWeight: active ? 600 : 500,
                  color: active ? 'var(--primary)' : 'var(--text-muted)',
                  background: active ? 'var(--primary-light)' : 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  if (!active) {
                    e.target.style.background = 'var(--surface-hover)';
                    e.target.style.color = 'var(--text)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!active) {
                    e.target.style.background = 'transparent';
                    e.target.style.color = 'var(--text-muted)';
                  }
                }}
              >
                <Icon size={20} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* BOTTOM SECTION: NOTIFICATIONS, SETTINGS & SIGN OUT */}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '4px', borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
          <NotificationBell />

          <button
            onClick={() => navigate('/settings')}
            style={{
              padding: '12px 20px',
              margin: '0 12px',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              fontSize: '15px',
              fontWeight: isSettingsActive ? 600 : 500,
              color: isSettingsActive ? 'var(--primary)' : 'var(--text-muted)',
              background: isSettingsActive ? 'var(--primary-light)' : 'transparent',
              border: 'none',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              if (!isSettingsActive) {
                e.target.style.background = 'var(--surface-hover)';
                e.target.style.color = 'var(--text)';
              }
            }}
            onMouseLeave={(e) => {
              if (!isSettingsActive) {
                e.target.style.background = 'transparent';
                e.target.style.color = 'var(--text-muted)';
              }
            }}
          >
            <Settings size={20} />
            <span>Settings</span>
          </button>

          <button
            onClick={handleLogout}
            style={{
              padding: '12px 20px',
              margin: '0 12px',
              borderRadius: 'var(--radius-md)',
              color: 'var(--danger)',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              fontSize: '15px',
              fontWeight: 500,
              cursor: 'pointer',
              background: 'transparent',
              border: 'none',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.target.style.background = 'var(--danger-light)';
            }}
            onMouseLeave={(e) => {
              e.target.style.background = 'transparent';
            }}
          >
            <LogOut size={20} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div
        style={{
          marginLeft: 'var(--sidebar-width)',
          minHeight: '100vh',
          background: 'var(--bg)',
          display: 'flex',
          justifyContent: 'center',
          padding: '32px 24px',
          flex: 1,
        }}
      >
        <div style={{ width: '100%', maxWidth: 'var(--content-max-width)' }}>
          <EmailVerificationBanner />
          {children}
        </div>
      </div>
    </div>
  );
};
