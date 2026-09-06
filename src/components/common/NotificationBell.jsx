// src/components/common/NotificationBell.jsx
import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';

export const NotificationBell = ({ size = 20, isMobile = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [pulse2s, setPulse2s] = useState(false);
  const prevCountRef = useRef(null);

  useEffect(() => {
    if (!currentUser) {
      setUnreadCount(0);
      prevCountRef.current = null;
      return;
    }

    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', currentUser.uid),
      where('read', '==', false)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const count = snapshot.size;
        if (prevCountRef.current !== null && count > prevCountRef.current) {
          // Trigger 2s css animation when new notification arrives
          setPulse2s(true);
          setTimeout(() => {
            setPulse2s(false);
          }, 2000);
        }
        prevCountRef.current = count;
        setUnreadCount(count);
      },
      (error) => {
        console.error('Error listening to unread notifications:', error);
      }
    );

    return () => unsubscribe();
  }, [currentUser]);

  const isActive = location.pathname === '/notifications';
  // Pulse animation applied to bell icon ONLY while unread count > 5, or 2s when new notification arrives
  const animationClass = unreadCount > 5 ? 'bell-pulse' : (pulse2s ? 'bell-pulse-2s' : '');

  if (isMobile) {
    return (
      <button
        onClick={() => navigate('/notifications')}
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '8px',
          borderRadius: '50%',
          color: isActive ? 'var(--primary)' : 'var(--text-muted)',
          background: isActive ? 'var(--primary-light)' : 'transparent',
          border: 'none',
          cursor: 'pointer',
          transition: 'all 0.2s ease',
        }}
        title="Notifications"
      >
        <span className={animationClass} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          <Bell size={size} />
        </span>
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '4px',
              right: '4px',
              minWidth: '16px',
              height: '16px',
              borderRadius: '999px',
              background: 'var(--danger)',
              color: '#FFFFFF',
              fontSize: '10px',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px',
              border: '2px solid var(--bg-pure)',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      onClick={() => navigate('/notifications')}
      style={{
        padding: '12px 20px',
        margin: '0 12px',
        borderRadius: 'var(--radius-md)',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        fontSize: '15px',
        fontWeight: isActive ? 600 : 500,
        color: isActive ? 'var(--primary)' : 'var(--text-muted)',
        background: isActive ? 'var(--primary-light)' : 'transparent',
        border: 'none',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        position: 'relative',
        width: 'calc(100% - 24px)',
        textAlign: 'left',
      }}
      onMouseEnter={(e) => {
        if (!isActive) {
          e.currentTarget.style.background = 'var(--surface-hover)';
          e.currentTarget.style.color = 'var(--text)';
        }
      }}
      onMouseLeave={(e) => {
        if (!isActive) {
          e.currentTarget.style.background = 'transparent';
          e.currentTarget.style.color = 'var(--text-muted)';
        }
      }}
      title="Notifications"
    >
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <span className={animationClass} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          <Bell size={size} />
        </span>
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-6px',
              right: '-8px',
              minWidth: '16px',
              height: '16px',
              borderRadius: '999px',
              background: 'var(--danger)',
              color: '#FFFFFF',
              fontSize: '10px',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px',
              border: '2px solid var(--bg-pure)',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </div>
      <span style={{ flex: 1 }}>Notifications</span>
    </button>
  );
};
