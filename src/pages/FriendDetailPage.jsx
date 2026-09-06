// src/pages/FriendDetailPage.jsx
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getUserById } from '../services/userService';
import { getUserExpenses, getUserBalances } from '../services/expenseService';
import {
  recordSettlement,
  createSettlementRequest,
  getPendingSettlementRequestBetween,
  requestBalanceSettlement,
  sendBalanceReminder,
  markBalanceAsPaid,
} from '../services/settlementService';
import { getRemainingBalanceAmount } from '../services/remainingBalanceService';
import { notifySettleRequest } from '../services/notificationService';
import { formatCurrency, EXPENSE_CATEGORIES } from '../utils/balanceCalculator';
import { Card, Avatar, Button, Spinner, EmptyState, Modal, PageHeader, Input, Badge } from '../components/common/UI';
import { ExpenseLinks } from '../components/common/ExpenseLinks';
import { format, isToday } from 'date-fns';
import toast from 'react-hot-toast';


export const FriendDetailPage = () => {
  const { id: friendId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [searchParams] = useSearchParams();
  
  const [friend, setFriend] = useState(null);
  const [balance, setBalance] = useState(0);
  const [balanceData, setBalanceData] = useState({});
  const [remainingBalance, setRemainingBalance] = useState(0);
  const [expenseLinks, setExpenseLinks] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [settlingUp, setSettlingUp] = useState(false);
  const [showSettleModal, setShowSettleModal] = useState(searchParams.get('action') === 'settle');
  const [settleAmount, setSettleAmount] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const load = async () => {
    try {
      // Fetch friend data
      const friendData = await getUserById(friendId);
      if (!friendData) {
        toast.error('Friend not found');
        navigate('/friends');
        return;
      }
      setFriend(friendData);

      // Fetch balance and remaining balance
      const balances = await getUserBalances(currentUser.uid);
      const bData = balances[friendId] || { amount: 0 };
      setBalance(bData.amount || 0);
      setBalanceData(bData);
      setExpenseLinks(bData.expenseLinks || []);

      const rbAmount = await getRemainingBalanceAmount(currentUser.uid, friendId);
      setRemainingBalance(rbAmount);

      // Fetch all expenses involving current user
      const allExpenses = await getUserExpenses(currentUser.uid);
      // Filter for expenses involving both current user and this friend
      const sharedExpenses = allExpenses.filter(exp => 
        exp.participantIds.includes(friendId)
      ).sort((a, b) => new Date(b.date) - new Date(a.date));
      setExpenses(sharedExpenses);
    } catch (err) {
      console.error('Error loading friend details:', err);
      toast.error('Failed to load friend details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser && friendId) {
      load();
    }
  }, [currentUser, friendId, navigate]);

  const handleSettleUp = async () => {
    if (!settleAmount || isNaN(parseFloat(settleAmount))) {
      toast.error('Please enter a valid amount');
      return;
    }

    const amountPaid = parseFloat(settleAmount);
    if (amountPaid <= 0) {
      toast.error('Amount must be greater than 0');
      return;
    }

    try {
      setSettlingUp(true);
      // If balance is positive, friend owes current user (friend is payer)
      // If balance is negative, current user owes friend (currentUser is payer)
      const payerId = balance > 0 ? friendId : currentUser.uid;
      const receiverId = balance > 0 ? currentUser.uid : friendId;
      const exactOwed = Math.abs(balance);

      await recordSettlement({ payerId, receiverId, amount: amountPaid, exactOwed });
      toast.success('Settlement recorded!');
      setShowSettleModal(false);
      setSettleAmount('');
      await load();
    } catch (err) {
      console.error('Error settling up:', err);
      toast.error('Failed to settle up');
    } finally {
      setSettlingUp(false);
    }
  };

  const handleDebtorSettleRequest = async () => {
    if (!balanceData.balanceDocId) {
      toast.error('Balance record not found');
      return;
    }
    setActionLoading(true);
    try {
      await requestBalanceSettlement({
        balanceId: balanceData.balanceDocId,
        debtorUid: currentUser.uid,
        creditorUid: friendId,
        amount: Math.abs(balance),
        debtorName: currentUser.displayName || 'Someone',
      });
      toast.success('Settle request sent to creditor!');
      await load();
    } catch (err) {
      console.error('Error sending settle request:', err);
      toast.error('Failed to send settle request');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreditorRemind = async () => {
    if (!balanceData.balanceDocId) {
      toast.error('Balance record not found');
      return;
    }

    // Daily throttle check (resets at local midnight)
    if (balanceData.lastRemindedAt) {
      try {
        const lastDate = balanceData.lastRemindedAt.toDate
          ? balanceData.lastRemindedAt.toDate()
          : new Date(balanceData.lastRemindedAt);
        if (isToday(lastDate)) {
          toast('Reminder already sent today. You can send another reminder tomorrow.', { icon: '⏳' });
          return;
        }
      } catch (e) {
        console.error('Error checking reminder date:', e);
      }
    }

    setActionLoading(true);
    try {
      await sendBalanceReminder({
        balanceId: balanceData.balanceDocId,
        creditorUid: currentUser.uid,
        debtorUid: friendId,
        amount: Math.abs(balance),
        creditorName: currentUser.displayName || 'Someone',
        debtorName: friend?.name || 'Friend',
      });
      toast.success('Reminder sent');
      await load();
    } catch (err) {
      console.error('Error sending reminder:', err);
      toast.error('Failed to send reminder');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreditorMarkAsPaid = async () => {
    if (!balanceData.balanceDocId) {
      toast.error('Balance record not found');
      return;
    }
    setActionLoading(true);
    try {
      await markBalanceAsPaid({
        balanceId: balanceData.balanceDocId,
        debtorId: friendId,
        creditorId: currentUser.uid,
        amount: Math.abs(balance),
        creditorName: currentUser.displayName || 'Someone',
        debtorName: friend?.name || 'Friend',
      });
      toast.success('Payment confirmed & balance marked as paid!');
      await load();
    } catch (err) {
      console.error('Error marking as paid:', err);
      toast.error('Failed to mark as paid');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
        <Spinner size={32} color="var(--primary)" />
      </div>
    );
  }

  if (!friend) {
    return (
      <EmptyState 
        emoji="🤷" 
        title="Friend not found"
        subtitle="This friend no longer exists"
        action={<Button onClick={() => navigate('/friends')}>Back to Friends</Button>}
      />
    );
  }

  const owesMe = balance > 0;
  const settled = Math.abs(balance) < 0.01;
  const isPending = balanceData.settleRequestStatus === 'pending';

  // Check throttle (resets at midnight) for remind button
  let reminderDisabled = false;
  if (balanceData.lastRemindedAt) {
    try {
      const lastDate = balanceData.lastRemindedAt.toDate
        ? balanceData.lastRemindedAt.toDate()
        : new Date(balanceData.lastRemindedAt);
      if (isToday(lastDate)) {
        reminderDisabled = true;
      }
    } catch (e) {
      console.error('Error checking reminder date:', e);
    }
  }

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader 
        title={friend.name}
        onBack={() => navigate('/friends')}
      />

      <div style={{ padding: '16px' }}>
        {/* Friend Header */}
        <Card
          id={`balance-${balanceData.balanceDocId || friendId}`}
          style={{ padding: '24px', textAlign: 'center', marginBottom: '20px' }}
        >
          <Avatar name={friend.name} color={friend.avatarColor} size={80} />
          <h2 style={{ fontSize: '22px', fontWeight: 800, marginTop: '16px', marginBottom: '4px' }}>
            {friend.name}
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '16px' }}>
            {friend.email || friend.phone}
          </p>

          {/* Balance Display */}
          {settled ? (
            <div style={{ 
              padding: '12px 16px', 
              background: '#F0F0F0', 
              borderRadius: '12px',
              marginBottom: '16px'
            }}>
              <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Settled up</p>
            </div>
          ) : (
            <div style={{ 
              padding: '12px 16px', 
              background: owesMe ? 'var(--primary)22' : 'var(--danger)22', 
              borderRadius: '12px',
              marginBottom: '16px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '4px' }}>
                <p style={{ color: owesMe ? 'var(--primary)' : 'var(--danger)', fontSize: '12px', margin: 0 }}>
                  {owesMe ? 'OWES YOU' : 'YOU OWE'}
                </p>
                {isPending && (
                  <Badge color="#EA580C" bg="#FFF7ED">Pending</Badge>
                )}
              </div>
              <p style={{ 
                color: owesMe ? 'var(--primary)' : 'var(--danger)', 
                fontSize: '28px', 
                fontWeight: 800,
                marginBottom: '4px'
              }}>
                {formatCurrency(Math.abs(balance))}
              </p>
              <ExpenseLinks
                expenseLinks={expenseLinks}
                totalAmount={balance}
                color={owesMe ? 'var(--primary)' : 'var(--danger)'}
                showTotal={expenseLinks.length > 1}
              />
              {Math.abs(remainingBalance) > 0.01 && (
                <p style={{ 
                  color: '#2196F3', 
                  fontSize: '12px', 
                  marginTop: '8px',
                  paddingTop: '8px',
                  borderTop: '1px solid rgba(33, 150, 243, 0.3)'
                }}>
                  Remaining Balance: {formatCurrency(Math.abs(remainingBalance))}
                </p>
              )}
            </div>
          )}

          {/* RED: Debtor (You owe) Settle Request */}
          {!settled && !owesMe && (
            <div style={{ marginBottom: '12px' }}>
              <Button 
                onClick={handleDebtorSettleRequest}
                loading={actionLoading}
                disabled={isPending}
                fullWidth
                style={{
                  background: isPending ? '#94A3B8' : '#EA580C',
                  color: '#FFFFFF',
                  borderRadius: '6px',
                  padding: '12px',
                  border: 'none',
                  fontWeight: 700,
                }}
              >
                {isPending ? '⏳ Settle Request Pending' : 'Settle Request'}
              </Button>
            </div>
          )}

          {/* GREEN: Creditor (Owed to me) Remind / Settle Up / Mark as Paid */}
          {!settled && owesMe && (
            <div style={{ marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {isPending ? (
                <Button
                  onClick={handleCreditorMarkAsPaid}
                  loading={actionLoading}
                  fullWidth
                  style={{
                    background: '#16A34A',
                    color: '#FFFFFF',
                    borderRadius: '6px',
                    padding: '12px',
                    border: 'none',
                    fontWeight: 700,
                  }}
                >
                  Mark as Paid
                </Button>
              ) : (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <Button
                    onClick={handleCreditorRemind}
                    disabled={reminderDisabled}
                    loading={actionLoading}
                    style={{
                      flex: 1,
                      background: reminderDisabled ? '#94A3B8' : '#2563EB',
                      color: '#FFFFFF',
                      borderRadius: '6px',
                      padding: '12px',
                      border: 'none',
                      fontWeight: 700,
                      opacity: reminderDisabled ? 0.7 : 1,
                    }}
                  >
                    Remind
                  </Button>
                  <Button
                    onClick={() => {
                      setSettleAmount(formatCurrency(Math.abs(balance)).replace(/[^\d.]/g, ''));
                      setShowSettleModal(true);
                    }}
                    style={{
                      flex: 1,
                      background: 'var(--primary)',
                      color: '#FFFFFF',
                      borderRadius: '6px',
                      padding: '12px',
                      border: 'none',
                      fontWeight: 700,
                    }}
                  >
                    Settle Up
                  </Button>
                </div>
              )}
            </div>
          )}

          <Button 
            onClick={() => navigate(`/expenses/new?friendId=${friendId}`)}
            variant="ghost"
            fullWidth
          >
            Add Expense
          </Button>
        </Card>

        {/* Shared Expenses */}
        <div>
          <h3 style={{ fontWeight: 700, marginBottom: '12px', fontSize: '15px' }}>
            Shared Expenses
          </h3>

          {expenses.length === 0 ? (
            <EmptyState 
              emoji="🧾" 
              title="No shared expenses"
              subtitle="Add an expense to start tracking"
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {expenses.map(exp => {
                const cat = EXPENSE_CATEGORIES.find(c => c.value === exp.category);
                const friendShare = exp.splits?.[friendId] || 0;
                const currentUserShare = exp.splits?.[currentUser.uid] || 0;

                return (
                  <Card 
                    key={exp.id} 
                    onClick={() => navigate(`/expenses/${exp.id}`)}
                    style={{ padding: '14px' }}
                  >
                    <div style={{ display: 'flex', gap: '12px' }}>
                      <div style={{ 
                        fontSize: '24px',
                        display: 'flex',
                        alignItems: 'center',
                        flexShrink: 0
                      }}>
                        {cat?.emoji || '📦'}
                      </div>
                      <div style={{ flex: 1 }}>
                        <p style={{ fontWeight: 600, fontSize: '14px' }}>{exp.description}</p>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                          {exp.paidBy === currentUser.uid 
                            ? `You paid ${formatCurrency(exp.amount)}` 
                            : `${friend.name} paid ${formatCurrency(exp.amount)}`
                          }
                        </p>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {format(new Date(exp.date), 'MMM d, yyyy')}
                        </p>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <p style={{ fontWeight: 700, fontSize: '14px', ...(exp.isSettled === true ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : {}) }}>
                          {formatCurrency(exp.paidBy === currentUser.uid ? currentUserShare : friendShare)}
                        </p>
                        <p style={{ 
                          fontSize: '11px', 
                          marginTop: '2px',
                          ...(exp.isSettled === true
                            ? { textDecoration: 'line-through', color: 'var(--text-muted)' }
                            : { color: exp.paidBy === currentUser.uid ? 'var(--danger)' : 'var(--primary)' }
                          )
                        }}>
                          {exp.paidBy === currentUser.uid ? 'you spent' : 'they spent'}
                        </p>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Settle Up Modal */}
      <Modal 
        open={showSettleModal} 
        onClose={() => {
          setShowSettleModal(false);
          setSettleAmount('');
        }}
        title="Settle Up"
      >
        <div style={{ paddingBottom: '20px' }}>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '16px' }}>
            {owesMe 
              ? `${friend.name} owes you ${formatCurrency(Math.abs(balance))}` 
              : `You owe ${friend.name} ${formatCurrency(Math.abs(balance))}`
            }
          </p>

          <Input
            type="number"
            label="Amount"
            placeholder="0.00"
            value={settleAmount}
            onChange={e => setSettleAmount(e.target.value)}
            step="0.01"
            min="0"
            inputMode="decimal"
            style={{ marginBottom: '8px' }}
          />

          {settleAmount && parseFloat(settleAmount) > Math.abs(balance) + 0.01 && (
            <p style={{ fontSize: '12px', color: '#2196F3', marginBottom: '16px' }}>
              💡 Paying more than owed will create a Remaining Balance
            </p>
          )}

          <div style={{ display: 'flex', gap: '12px' }}>
            <Button
              onClick={() => {
                setShowSettleModal(false);
                setSettleAmount('');
              }}
              variant="ghost"
              fullWidth
            >
              Cancel
            </Button>
            <Button
              onClick={handleSettleUp}
              loading={settlingUp}
              fullWidth
            >
              Confirm
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
