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
  Mail,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getNotificationsForUser,
  getSentNotificationsForUser,
  markNotificationRead,
  markAllNotificationsRead,
  getOrdinalSuffix,
} from '../../services/notificationService';
import { Card, Spinner, EmptyState, PageHeader, Button } from '../common/UI';
import { format, differenceInDays } from 'date-fns';
import toast from 'react-hot-toast';

import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { getUserById } from '../../services/userService';

export const NotificationsPage = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [sentNotifications, setSentNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // 'all' | 'unread' | 'sent'
  const [markingAll, setMarkingAll] = useState(false);
  const [expenseMap, setExpenseMap] = useState({});
  const [userMap, setUserMap] = useState({});

  const loadNotifications = async () => {
    if (!currentUser) return;
    try {
      const [list, sentList] = await Promise.all([
        getNotificationsForUser(currentUser.uid, 50),
        getSentNotificationsForUser(currentUser.uid, 50),
      ]);
      setNotifications(list);
      setSentNotifications(sentList);

      const allNotifs = [...list, ...sentList];

      // Fetch user profiles for all recipients and senders
      const uids = Array.from(
        new Set(
          allNotifs
            .flatMap(n => [n.recipientUid, n.senderUid])
            .filter(Boolean)
        )
      );
      if (uids.length > 0) {
        const users = await Promise.all(uids.map(uid => getUserById(uid)));
        const uMap = {};
        users.filter(Boolean).forEach(u => { uMap[u.id] = u; });
        setUserMap(uMap);
      }

      // Fetch descriptions for related expenses from both received and sent notifications
      const expenseIds = Array.from(new Set(allNotifs.map(n => n.relatedExpenseId).filter(Boolean)));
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
    : filter === 'sent'
    ? sentNotifications
    : notifications;

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader
        title="Notifications"
        onBack={() => navigate(-1)}
        right={
          filter !== 'sent' && unreadCount > 0 ? (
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
          <button
            onClick={() => setFilter('sent')}
            style={{
              flex: 1,
              padding: '8px 12px',
              border: 'none',
              borderRadius: 'calc(var(--radius-md) - 2px)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              background: filter === 'sent' ? 'var(--surface)' : 'transparent',
              color: filter === 'sent' ? 'var(--primary)' : 'var(--text-muted)',
              boxShadow: filter === 'sent' ? 'var(--shadow-sm)' : 'none',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            Sent ({sentNotifications.length})
          </button>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
            <Spinner size={32} color="var(--primary)" />
          </div>
        ) : filteredNotifications.length === 0 ? (
          <EmptyState
            emoji={filter === 'sent' ? '✉️' : '🔔'}
            title={
              filter === 'unread'
                ? 'No unread notifications'
                : filter === 'sent'
                ? 'No sent emails yet'
                : 'No notifications yet'
            }
            subtitle={
              filter === 'unread'
                ? 'You are all caught up!'
                : filter === 'sent'
                ? 'Reminders and settlement requests you send to friends will appear here'
                : 'Settlement requests, reminders, and group updates will appear here'
            }
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {filteredNotifications.map((notif) => {
              const isSent = filter === 'sent';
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

              // Display names and messages
              const recipientUser = notif.recipientUid ? userMap[notif.recipientUid] : null;
              const senderUser = notif.senderUid ? userMap[notif.senderUid] : null;
              const senderDisplayName = notif.senderName || senderUser?.name || senderUser?.email?.split('@')[0] || 'Someone';
              const recipientDisplayName = notif.recipientName || recipientUser?.name || recipientUser?.email?.split('@')[0] || recipientUser?.phone || 'Friend';
              const reminderOrdinal = notif.reminderCount ? getOrdinalSuffix(notif.reminderCount) : '1st';
              const isReminder = notif.type === 'settle_reminder';

              let displayMessage = notif.message;
              if (isSent) {
                if (isReminder) {
                  displayMessage = `Reminded ${recipientDisplayName} to settle (${reminderOrdinal} reminder).`;
                } else if (notif.type === 'settle_request') {
                  displayMessage = `Sent settle request to ${recipientDisplayName} for ${notif.amount ? (notif.currency || 'LKR') + ' ' + notif.amount : 'balance'}.`;
                } else if (notif.type === 'settle_confirmed') {
                  displayMessage = `Confirmed ${recipientDisplayName}'s payment of ${notif.amount ? (notif.currency || 'LKR') + ' ' + notif.amount : 'balance'}.`;
                }
              } else if (isReminder) {
                displayMessage = `${senderDisplayName} reminded you this is ${reminderOrdinal} reminder.`;
              }

              return (
                <Card
                  key={notif.id}
                  onClick={() => handleNotificationClick(notif)}
                  style={{
                    padding: '14px 16px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    background: (notif.read || isSent) ? 'var(--surface)' : 'var(--surface2)',
                    borderColor: (notif.read || isSent) ? 'var(--border)' : 'var(--primary)',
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
                    {isSent && notif.type === 'settle_reminder' ? (
                      <Mail size={20} color="#2563EB" />
                    ) : (
                      getNotificationIcon(notif.type)
                    )}
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1 }}>
                    {/* If sent: show "Sent to {recipientName}" */}
                    {isSent ? (
                      <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--primary)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Mail size={12} /> Sent to {recipientDisplayName}
                      </div>
                    ) : (
                      /* If settle_reminder: show "Requested {N} days ago" above */
                      isReminder && requestedDaysAgo !== null && (
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#2563EB', marginBottom: '2px' }}>
                          Requested {requestedDaysAgo === 0 ? 'today' : `${requestedDaysAgo} day${requestedDaysAgo !== 1 ? 's' : ''} ago`}
                        </div>
                      )
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <p
                        style={{
                          fontSize: '14px',
                          fontWeight: (notif.read || isSent) ? 500 : 700,
                          color: 'var(--text)',
                          lineHeight: '1.4',
                          margin: 0,
                        }}
                      >
                        {displayMessage}
                      </p>
                      {!notif.read && !isSent && (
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
                          if (!notif.read && !isSent) markNotificationRead(notif.id).catch(() => {});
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
