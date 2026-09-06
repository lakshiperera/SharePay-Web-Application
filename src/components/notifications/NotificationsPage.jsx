// src/components/notifications/NotificationsPage.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  CheckCheck,
  ArrowRight,
  Clock,
  DollarSign,
  UserPlus,
  UserMinus,
  Users,
  Receipt,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getNotificationsForUser,
  markNotificationRead,
  markAllNotificationsRead,
  getOrdinalSuffix,
} from '../../services/notificationService';
import { Card, Spinner, EmptyState, PageHeader, Button } from '../common/UI';
import { format, differenceInDays } from 'date-fns';
import toast from 'react-hot-toast';

import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';

export const NotificationsPage = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'
  const [markingAll, setMarkingAll] = useState(false);
  const [expenseMap, setExpenseMap] = useState({});

  const loadNotifications = async () => {
    if (!currentUser) return;
    try {
      const list = await getNotificationsForUser(currentUser.uid, 50);
      setNotifications(list);

      // Fetch descriptions for related expenses
      const expenseIds = Array.from(new Set(list.map(n => n.relatedExpenseId).filter(Boolean)));
      if (expenseIds.length > 0) {
        const entries = await Promise.all(
          expenseIds.map(async (id) => {
            try {
              const expDoc = await getDoc(doc(db, 'expenses', id));
              return expDoc.exists() ? [id, expDoc.data().description] : [id, null];
            } catch {
              return [id, null];
            }
          })
        );
        setExpenseMap(Object.fromEntries(entries));
      }
    } catch (err) {
      console.error('Error fetching notifications:', err);
      toast.error('Failed to load notifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [currentUser]);

  const handleMarkAllRead = async () => {
    if (!currentUser || markingAll) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(currentUser.uid);
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      toast.success('All notifications marked as read');
    } catch (err) {
      console.error('Error marking all notifications read:', err);
      toast.error('Failed to mark all as read');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleNotificationClick = async (notif) => {
    if (!notif.read) {
      try {
        await markNotificationRead(notif.id);
        setNotifications(prev =>
          prev.map(n => (n.id === notif.id ? { ...n, read: true } : n))
        );
      } catch (err) {
        console.error('Error marking notification read:', err);
      }
    }

    // Direct navigation with highlighted element anchor / context
    if (notif.type === 'settle_reminder' || notif.relatedBalanceId) {
      const anchor = notif.relatedBalanceId || notif.senderUid;
      navigate(`/dashboard#balance-${anchor}`);
    } else if (notif.relatedGroupId) {
      let hash = '';
      if (notif.relatedExpenseId) {
        hash = `#expense-${notif.relatedExpenseId}`;
      } else if (notif.senderUid) {
        hash = `#balance-${notif.senderUid}`;
      }
      navigate(`/groups/${notif.relatedGroupId}${hash}`);
    } else if (notif.relatedExpenseId) {
      navigate(`/expenses/${notif.relatedExpenseId}`);
    } else if (notif.type === 'settle_request') {
      navigate('/settlement-requests');
    } else if (notif.type === 'settle_confirmed') {
      if (notif.senderUid) {
        navigate(`/friends/${notif.senderUid}`);
      } else {
        navigate('/friends');
      }
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'settle_request':
        return <DollarSign size={20} color="#EA580C" />;
      case 'settle_confirmed':
        return <CheckCircle2 size={20} color="#10B981" />;
      case 'settle_reminder':
        return <Clock size={20} color="#2563EB" />;
      case 'member_added':
        return <UserPlus size={20} color="var(--primary)" />;
      case 'member_removed':
        return <UserMinus size={20} color="var(--danger)" />;
      case 'group_settle_all':
        return <Users size={20} color="var(--primary)" />;
      default:
        return <Bell size={20} color="var(--primary)" />;
    }
  };

  const getIconBackground = (type) => {
    switch (type) {
      case 'settle_request':
        return 'rgba(234, 88, 12, 0.12)';
      case 'settle_confirmed':
        return 'rgba(16, 185, 129, 0.12)';
      case 'settle_reminder':
        return 'rgba(37, 99, 235, 0.12)';
      case 'member_added':
        return 'rgba(0, 196, 140, 0.12)';
      case 'member_removed':
        return 'rgba(239, 68, 68, 0.12)';
      default:
        return 'var(--primary-light)';
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;
  const filteredNotifications = filter === 'unread'
    ? notifications.filter(n => !n.read)
    : notifications;

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader
        title="Notifications"
        onBack={() => navigate(-1)}
        right={
          unreadCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleMarkAllRead}
              loading={markingAll}
              style={{
                fontSize: '12px',
                padding: '6px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <CheckCheck size={15} />
              Mark all read
            </Button>
          ) : null
        }
      />

      <div style={{ padding: '16px' }}>
        {/* Filter Bar */}
        <div
          style={{
            display: 'flex',
            gap: '8px',
            marginBottom: '16px',
            background: 'var(--surface2)',
            borderRadius: 'var(--radius-md)',
            padding: '4px',
          }}
        >
          <button
            onClick={() => setFilter('all')}
            style={{
              flex: 1,
              padding: '8px 12px',
              border: 'none',
              borderRadius: 'calc(var(--radius-md) - 2px)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              background: filter === 'all' ? 'var(--surface)' : 'transparent',
              color: filter === 'all' ? 'var(--primary)' : 'var(--text-muted)',
              boxShadow: filter === 'all' ? 'var(--shadow-sm)' : 'none',
              transition: 'all 0.2s ease',
            }}
          >
            All ({notifications.length})
          </button>
          <button
            onClick={() => setFilter('unread')}
            style={{
              flex: 1,
              padding: '8px 12px',
              border: 'none',
              borderRadius: 'calc(var(--radius-md) - 2px)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              background: filter === 'unread' ? 'var(--surface)' : 'transparent',
              color: filter === 'unread' ? 'var(--primary)' : 'var(--text-muted)',
              boxShadow: filter === 'unread' ? 'var(--shadow-sm)' : 'none',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            Unread
            {unreadCount > 0 && (
              <span
                style={{
                  background: 'var(--primary)',
                  color: '#fff',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '1px 6px',
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
            <Spinner size={32} color="var(--primary)" />
          </div>
        ) : filteredNotifications.length === 0 ? (
          <EmptyState
            emoji="🔔"
            title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            subtitle={
              filter === 'unread'
                ? 'You are all caught up!'
                : 'Settlement requests, reminders, and group updates will appear here'
            }
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {filteredNotifications.map((notif) => {
              const hasNavigation = Boolean(
                notif.relatedGroupId ||
                notif.relatedExpenseId ||
                notif.relatedBalanceId ||
                notif.type === 'settle_request' ||
                notif.type === 'settle_reminder' ||
                notif.type === 'settle_confirmed'
              );

              // Calculate days ago for reminders
              let requestedDaysAgo = null;
              if (notif.type === 'settle_reminder' && notif.originalRequestedAt) {
                const origDate = notif.originalRequestedAt.toDate
                  ? notif.originalRequestedAt.toDate()
                  : new Date(notif.originalRequestedAt.seconds ? notif.originalRequestedAt.seconds * 1000 : notif.originalRequestedAt);
                requestedDaysAgo = differenceInDays(new Date(), origDate);
              }

              // Reminder custom message wording: "{senderName} reminded you this is their {N}{suffix} reminder"
              const senderDisplayName = notif.senderName || 'Someone';
              const reminderOrdinal = notif.reminderCount ? getOrdinalSuffix(notif.reminderCount) : '1st';
              const isReminder = notif.type === 'settle_reminder';

              return (
                <Card
                  key={notif.id}
                  onClick={() => handleNotificationClick(notif)}
                  style={{
                    padding: '14px 16px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    background: notif.read ? 'var(--surface)' : 'var(--surface2)',
                    borderColor: notif.read ? 'var(--border)' : 'var(--primary)',
                    position: 'relative',
                    cursor: 'pointer',
                  }}
                >
                  {/* Icon */}
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '10px',
                      background: getIconBackground(notif.type),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getNotificationIcon(notif.type)}
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1 }}>
                    {/* If settle_reminder: show "Requested {N} days ago" above */}
                    {isReminder && requestedDaysAgo !== null && (
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#2563EB', marginBottom: '2px' }}>
                        Requested {requestedDaysAgo === 0 ? 'today' : `${requestedDaysAgo} day${requestedDaysAgo !== 1 ? 's' : ''} ago`}
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <p
                        style={{
                          fontSize: '14px',
                          fontWeight: notif.read ? 500 : 700,
                          color: 'var(--text)',
                          lineHeight: '1.4',
                          margin: 0,
                        }}
                      >
                        {isReminder
                          ? `${senderDisplayName} reminded you this is their ${reminderOrdinal} reminder.`
                          : notif.message}
                      </p>
                      {!notif.read && (
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: 'var(--primary)',
                            flexShrink: 0,
                          }}
                        />
                      )}
                    </div>

                    {/* Expense Link if relatedExpenseId present */}
                    {notif.relatedExpenseId && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!notif.read) markNotificationRead(notif.id).catch(() => {});
                          navigate(`/expenses/${notif.relatedExpenseId}`);
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '12px',
                          color: 'var(--primary)',
                          fontWeight: 600,
                          marginTop: '4px',
                          cursor: 'pointer',
                        }}
                      >
                        <Receipt size={13} /> View {expenseMap[notif.relatedExpenseId] || 'Expense'}
                      </div>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginTop: '6px',
                      }}
                    >
                      {/* Strictly formatted: Month Date, Year · Time */}
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {notif.createdAt?.seconds
                          ? format(new Date(notif.createdAt.seconds * 1000), 'MMMM d, yyyy · h:mm a')
                          : format(new Date(), 'MMMM d, yyyy · h:mm a')}
                      </span>
                      {hasNavigation && (
                        <span
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px',
                            fontSize: '12px',
                            color: 'var(--primary)',
                            fontWeight: 600,
                          }}
                        >
                          View <ArrowRight size={12} />
                        </span>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
