// src/components/layout/MobileLayout.jsx
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { EmailVerificationBanner } from '../common/EmailVerificationBanner';
import { NotificationBell } from '../common/NotificationBell';
import {
  Home, Users, UserCheck, Activity, Plus, Settings,
} from 'lucide-react';

export const MobileLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = [
    { icon: Home, label: 'Home', path: '/dashboard', id: 'home' },
    { icon: Users, label: 'Groups', path: '/groups', id: 'groups' },
    { icon: Plus, label: 'Add', path: '/expenses/new', id: 'fab' },
    { icon: UserCheck, label: 'Friends', path: '/friends', id: 'friends' },
    { icon: Activity, label: 'Activity', path: '/activity', id: 'activity' },
  ];

  const isActive = (path) => location.pathname === path;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        background: 'var(--bg)',
        paddingBottom: 'var(--bottom-nav-height)',
      }}
    >
      {/* MOBILE HEADER */}
      <div
        style={{
          height: '56px',
          background: 'var(--bg-pure)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingLeft: '16px',
          paddingRight: '16px',
          position: 'sticky',
          top: 0,
          zIndex: 50,
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <img
          src="/img/logo.png"
          alt="SharePay"
          style={{ height: '28px', width: 'auto', objectFit: 'contain', cursor: 'pointer' }}
          onClick={() => navigate('/dashboard')}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <NotificationBell isMobile size={20} />
          <button
            onClick={() => navigate('/settings')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '8px',
              borderRadius: '50%',
              color: isActive('/settings') ? 'var(--primary)' : 'var(--text-muted)',
              background: isActive('/settings') ? 'var(--primary-light)' : 'transparent',
              border: 'none',
              cursor: 'pointer',
            }}
            title="Settings"
          >
            <Settings size={20} />
          </button>
        </div>
      </div>

      {/* PAGE CONTENT */}
      <div style={{ flex: 1, overflow: 'auto' }}>
        <div style={{ padding: '12px 16px 0' }}>
          <EmailVerificationBanner />
        </div>
        {children}
      </div>

      {/* BOTTOM NAVIGATION */}
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: 'var(--bottom-nav-height)',
          background: 'var(--bg-pure)',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-around',
          paddingBottom: 'env(safe-area-inset-bottom)',
          zIndex: 100,
          boxShadow: '0 -2px 12px rgba(0,0,0,0.08)',
        }}
      >
        {navItems.map((item, idx) => {
          const Icon = item.icon;
          const active = isActive(item.path);
          const isFAB = item.id === 'fab';

          if (isFAB) {
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.path)}
                style={{
                  position: 'absolute',
                  top: '-22px',
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #4CAF50, #66BB6A)',
                  border: '3px solid var(--bg-pure)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: 'var(--shadow-primary)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.target.style.transform = 'scale(1.1)';
                }}
                onMouseLeave={(e) => {
                  e.target.style.transform = 'scale(1)';
                }}
              >
                <Icon size={22} color="#FFFFFF" />
              </button>
            );
          }

          return (
            <button
              key={item.id}
              onClick={() => navigate(item.path)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                fontSize: '10px',
                fontWeight: 500,
                color: active ? 'var(--primary)' : 'var(--text-muted)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                padding: '8px 12px',
              }}
              onMouseEnter={(e) => {
                e.target.style.color = 'var(--primary)';
              }}
              onMouseLeave={(e) => {
                e.target.style.color = active ? 'var(--primary)' : 'var(--text-muted)';
              }}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
