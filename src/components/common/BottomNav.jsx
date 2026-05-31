// src/components/common/BottomNav.jsx
import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const navItems = [
  { path: '/dashboard', icon: '🏠', label: 'Home' },
  { path: '/groups', icon: '👥', label: 'Groups' },
  { path: '/expenses/new', icon: null, label: 'Add', isAction: true },
  { path: '/friends', icon: '🤝', label: 'Friends' },
  { path: '/activity', icon: '📊', label: 'Activity' },
];

export const BottomNav = () => {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <nav style={{
      position: 'fixed', bottom: 0, left: 0, right: 0,
      background: 'var(--bg-card)', borderTop: '1px solid var(--border)',
      display: 'flex', alignItems: 'center', justifyContent: 'space-around',
      padding: '8px 0 max(8px, env(safe-area-inset-bottom))',
      zIndex: 100, maxWidth: '480px', margin: '0 auto',
    }}>
      {navItems.map(item => {
        const isActive = location.pathname.startsWith(item.path) && !item.isAction;
        if (item.isAction) {
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              style={{
                width: 52, height: 52, borderRadius: '16px',
                background: 'var(--primary)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '26px', boxShadow: '0 4px 20px rgba(29,185,84,0.4)',
                transform: 'translateY(-8px)',
                border: 'none', cursor: 'pointer',
              }}
            >
              ＋
            </button>
          );
        }
        return (
          <button
            key={item.path}
            onClick={() => navigate(item.path)}
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              gap: '3px', padding: '4px 12px', border: 'none', background: 'none',
              cursor: 'pointer', color: isActive ? 'var(--primary)' : 'var(--text-muted)',
              transition: 'color 0.2s', flex: 1,
            }}
          >
            <span style={{ fontSize: '20px' }}>{item.icon}</span>
            <span style={{ fontSize: '10px', fontWeight: isActive ? 700 : 500 }}>{item.label}</span>
            {isActive && (
              <div style={{
                width: '4px', height: '4px', borderRadius: '50%',
                background: 'var(--primary)', marginTop: '1px',
              }} />
            )}
          </button>
        );
      })}
    </nav>
  );
};
