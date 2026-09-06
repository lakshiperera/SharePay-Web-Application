// src/pages/SettlementRequestsPage.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, XCircle, Clock, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getUserById } from '../services/userService';
import {
  getIncomingSettlementRequests,
  getOutgoingSettlementRequests,
  respondToSettlementRequest,
} from '../services/settlementService';
import { notifySettleConfirmed } from '../services/notificationService';
import { formatCurrency } from '../utils/balanceCalculator';
import { Card, Avatar, Button, Spinner, EmptyState, PageHeader, Badge } from '../components/common/UI';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const STATUS_CONFIG = {
  pending:  { label: 'Pending',  color: '#F59E0B', bg: 'rgba(245,158,11,0.1)' },
  approved: { label: 'Approved', color: '#10B981', bg: 'rgba(16,185,129,0.1)' },
  rejected: { label: 'Declined', color: '#EF4444', bg: 'rgba(239,68,68,0.1)' },
};

export const SettlementRequestsPage = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [tab, setTab] = useState('incoming'); // 'incoming' | 'outgoing'
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [userMap, setUserMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [respondingId, setRespondingId] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [inc, out] = await Promise.all([
        getIncomingSettlementRequests(currentUser.uid),
        getOutgoingSettlementRequests(currentUser.uid),
      ]);
      setIncoming(inc);
      setOutgoing(out);

      // Collect all other user IDs
      const uids = new Set();
      inc.forEach(r => uids.add(r.creditorId));
      out.forEach(r => uids.add(r.debtorId));
      uids.delete(currentUser.uid);

      const users = await Promise.all([...uids].map(uid => getUserById(uid)));
      const map = {};
      users.filter(Boolean).forEach(u => { map[u.id] = u; });
      setUserMap(map);
    } catch (err) {
      console.error('Error loading settlement requests:', err);
      toast.error('Failed to load requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  const handleRespond = async (requestId, action, creditorId, amount) => {
    setRespondingId(requestId);
    try {
      await respondToSettlementRequest({
        requestId,
        action,
        responderId: currentUser.uid,
      });

      if (action === 'approved') {
        // Notify creditor that payment was confirmed
        const me = userMap[currentUser.uid] || {};
        await notifySettleConfirmed({
          creditorUid: creditorId,
          debtorUid: currentUser.uid,
          amount: formatCurrency(amount),
          creditorName: me.name || currentUser.displayName || 'Someone',
        }).catch(() => {}); // non-critical
        toast.success('Payment approved! Settlement recorded ✅');
      } else {
        toast.success('Request declined');
      }

      // Refresh
      await loadData();
    } catch (err) {
      console.error('Error responding to request:', err);
      toast.error(err.message || 'Failed to respond to request');
    } finally {
      setRespondingId(null);
    }
  };

  const pendingIncoming = incoming.filter(r => r.status === 'pending').length;

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader title="Settlement Requests" onBack={() => navigate(-1)} />

      <div style={{ padding: '16px' }}>
        {/* Tabs */}
        <div style={{
          display: 'flex',
          gap: '8px',
          marginBottom: '20px',
          background: 'var(--surface2)',
          borderRadius: 'var(--radius-md)',
          padding: '4px',
        }}>
          {['incoming', 'outgoing'].map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                flex: 1,
                padding: '10px',
                border: 'none',
                borderRadius: 'calc(var(--radius-md) - 2px)',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
                fontFamily: 'var(--font)',
                background: tab === t ? 'var(--surface)' : 'transparent',
                color: tab === t ? 'var(--primary)' : 'var(--text-muted)',
                boxShadow: tab === t ? 'var(--shadow-sm)' : 'none',
                transition: 'all 0.2s ease',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              {t === 'incoming' ? <Clock size={14} /> : <Send size={14} />}
              {t === 'incoming' ? 'Incoming' : 'Sent'}
              {t === 'incoming' && pendingIncoming > 0 && (
                <span style={{
                  background: 'var(--danger)',
                  color: '#fff',
                  borderRadius: '999px',
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '1px 6px',
                  minWidth: '18px',
                  textAlign: 'center',
                }}>
                  {pendingIncoming}
                </span>
              )}
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
            <Spinner size={32} color="var(--primary)" />
          </div>
        ) : (
          <>
            {tab === 'incoming' && (
              <>
                {incoming.length === 0 ? (
                  <EmptyState
                    emoji="📭"
                    title="No incoming requests"
                    subtitle="Payment requests from friends will appear here"
                  />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {incoming.map(req => {
                      const creditor = userMap[req.creditorId];
                      const status = STATUS_CONFIG[req.status] || STATUS_CONFIG.pending;
                      const isPending = req.status === 'pending';
                      return (
                        <Card key={req.id} style={{ padding: '16px' }}>
                          <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                            <Avatar
                              name={creditor?.name || '?'}
                              color={creditor?.avatarColor}
                              size={44}
                            />
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div>
                                  <p style={{ fontWeight: 700, fontSize: '15px' }}>
                                    {creditor?.name || 'Unknown'}
                                  </p>
                                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                                    {req.createdAt?.seconds
                                      ? format(new Date(req.createdAt.seconds * 1000), 'MMM d, yyyy · h:mm a')
                                      : 'Just now'}
                                  </p>
                                </div>
                                <span style={{
                                  fontSize: '11px', fontWeight: 700,
                                  color: status.color, background: status.bg,
                                  padding: '3px 10px', borderRadius: '999px',
                                }}>
                                  {status.label}
                                </span>
                              </div>

                              <div style={{
                                marginTop: '12px',
                                padding: '10px 14px',
                                background: 'var(--surface2)',
                                borderRadius: '10px',
                              }}>
                                <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '2px' }}>
                                  Requesting
                                </p>
                                <p style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text)' }}>
                                  {formatCurrency(req.amount)}
                                </p>
                                {req.note && (
                                  <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '6px', fontStyle: 'italic' }}>
                                    "{req.note}"
                                  </p>
                                )}
                              </div>

                              {isPending && (
                                <div style={{ display: 'flex', gap: '10px', marginTop: '14px' }}>
                                  <Button
                                    onClick={() => handleRespond(req.id, 'rejected', req.creditorId, req.amount)}
                                    variant="ghost"
                                    size="sm"
                                    fullWidth
                                    loading={respondingId === req.id}
                                  >
                                    <XCircle size={14} />
                                    Decline
                                  </Button>
                                  <Button
                                    onClick={() => handleRespond(req.id, 'approved', req.creditorId, req.amount)}
                                    variant="primary"
                                    size="sm"
                                    fullWidth
                                    loading={respondingId === req.id}
                                  >
                                    <CheckCircle size={14} />
                                    Approve
                                  </Button>
                                </div>
                              )}
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {tab === 'outgoing' && (
              <>
                {outgoing.length === 0 ? (
                  <EmptyState
                    emoji="📤"
                    title="No requests sent"
                    subtitle="Requests you send will appear here"
                  />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {outgoing.map(req => {
                      const debtor = userMap[req.debtorId];
                      const status = STATUS_CONFIG[req.status] || STATUS_CONFIG.pending;
                      return (
                        <Card key={req.id} style={{ padding: '16px' }}>
                          <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                            <Avatar
                              name={debtor?.name || '?'}
                              color={debtor?.avatarColor}
                              size={44}
                            />
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div>
                                  <p style={{ fontWeight: 700, fontSize: '15px' }}>
                                    {debtor?.name || 'Unknown'}
                                  </p>
                                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                                    {req.createdAt?.seconds
                                      ? format(new Date(req.createdAt.seconds * 1000), 'MMM d, yyyy · h:mm a')
                                      : 'Just now'}
                                  </p>
                                </div>
                                <span style={{
                                  fontSize: '11px', fontWeight: 700,
                                  color: status.color, background: status.bg,
                                  padding: '3px 10px', borderRadius: '999px',
                                }}>
                                  {status.label}
                                </span>
                              </div>

                              <div style={{
                                marginTop: '12px',
                                padding: '10px 14px',
                                background: 'var(--surface2)',
                                borderRadius: '10px',
                              }}>
                                <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '2px' }}>
                                  You requested
                                </p>
                                <p style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text)' }}>
                                  {formatCurrency(req.amount)}
                                </p>
                                {req.note && (
                                  <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '6px', fontStyle: 'italic' }}>
                                    "{req.note}"
                                  </p>
                                )}
                              </div>

                              {req.status === 'approved' && (
                                <div style={{
                                  marginTop: '10px',
                                  padding: '8px 12px',
                                  background: 'rgba(16,185,129,0.1)',
                                  borderRadius: '8px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                }}>
                                  <CheckCircle size={14} color="#10B981" />
                                  <p style={{ fontSize: '12px', color: '#10B981', fontWeight: 600 }}>
                                    Payment approved & settlement recorded
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};
