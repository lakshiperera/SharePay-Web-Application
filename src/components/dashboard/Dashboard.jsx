// src/components/dashboard/Dashboard.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { getUserBalances } from '../../services/expenseService';
import { getUserExpenses } from '../../services/expenseService';
import { recordSettlement } from '../../services/settlementService';
import { getRemainingBalanceAmount, createRemainingBalance } from '../../services/remainingBalanceService';
import { getUserById } from '../../services/userService';
import { formatCurrency } from '../../utils/balanceCalculator';
import { Avatar, Card, Badge, Spinner, EmptyState, Button, Modal, Input, Toast } from '../common/UI';
import { EXPENSE_CATEGORIES } from '../../utils/balanceCalculator';
import { format } from 'date-fns';

export const Dashboard = () => {
  const { userProfile, currentUser } = useAuth();
  const navigate = useNavigate();
  const [balances, setBalances] = useState({});
  const [remainingBalances, setRemainingBalances] = useState({});
  const [expenses, setExpenses] = useState([]);
  const [userMap, setUserMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [settleUserData, setSettleUserData] = useState(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settlingUp, setSettlingUp] = useState(false);
  const [autoSettledFriends, setAutoSettledFriends] = useState({}); // { uid: { type: 'blue'|'green', message } }
  const [autoSettleToast, setAutoSettleToast] = useState({ visible: false, message: '', color: '#2ECC71' });

  useEffect(() => {
    if (!currentUser) return;
    const load = async () => {
      try {
        const [bals, exps] = await Promise.all([
          getUserBalances(currentUser.uid),
          getUserExpenses(currentUser.uid),
        ]);
        setBalances(bals);
        setExpenses(exps.slice(0, 10));
        // Fetch user details for balance display
        const uids = Object.keys(bals);
        const users = await Promise.all(uids.map(u => getUserById(u)));
        const map = {};
        users.filter(Boolean).forEach(u => { map[u.id] = u; });
        setUserMap(map);
        
        // Fetch remaining balances for each friend
        const rbMap = {};
        const autoSettledMap = {};
        for (const uid of uids) {
          const rbAmount = await getRemainingBalanceAmount(currentUser.uid, uid);
          if (Math.abs(rbAmount) > 0.01) {
            rbMap[uid] = rbAmount;
          }
          
          // Check for auto-settle conditions
          const debtAmount = Math.abs(bals[uid] || 0);
          
          // Case 1: Remaining balance covers the debt
          if (rbAmount >= debtAmount + 0.01 && debtAmount > 0.01) {
            autoSettledMap[uid] = { type: 'blue', message: 'Auto Settled' };
          }
          // Case 2: Debt is zero or near-zero but remaining balance exists (reverse expense netting)
          else if (debtAmount <= 0.01 && rbAmount > 0.01) {
            autoSettledMap[uid] = { type: 'green', message: 'Auto Settled' };
          }
        }
        setRemainingBalances(rbMap);
        setAutoSettledFriends(autoSettledMap);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [currentUser]);

  const totalOwed = Object.values(balances).filter(v => v > 0).reduce((a, b) => a + b, 0);
  const totalOwes = Math.abs(Object.values(balances).filter(v => v < 0).reduce((a, b) => a + b, 0));
  const netBalance = totalOwed - totalOwes;

  const handleTestCreateRemainingBalance = async () => {
    try {
      const firstFriendUid = Object.keys(balances)[0];
      if (!firstFriendUid) {
        toast.error('No friends to test with');
        return;
      }
      await createRemainingBalance(currentUser.uid, firstFriendUid, 150, null);
      toast.success('Test: Created remaining balance of 150! Refresh to see it.');
      // Refresh remaining balances
      const rbAmount = await getRemainingBalanceAmount(currentUser.uid, firstFriendUid);
      setRemainingBalances(prev => ({ ...prev, [firstFriendUid]: rbAmount }));
    } catch (err) {
      console.error('Test error:', err);
      toast.error('Test failed: ' + err.message);
    }
  };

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
      const payerId = settleUserData.owesMe ? settleUserData.uid : currentUser.uid;
      const receiverId = settleUserData.owesMe ? currentUser.uid : settleUserData.uid;
      const exactOwed = Math.abs(settleUserData.amount);

      await recordSettlement({ payerId, receiverId, amount: amountPaid, exactOwed });
      toast.success('Settlement recorded!');
      setShowSettleModal(false);
      setSettleAmount('');
      setSettleUserData(null);
      
      // Refresh balances and expenses
      const [bals, exps] = await Promise.all([
        getUserBalances(currentUser.uid),
        getUserExpenses(currentUser.uid),
      ]);
      setBalances(bals);
      setExpenses(exps.slice(0, 10));
      
      // Refresh remaining balances
      const rbMap = {};
      const uids = Object.keys(bals);
      for (const uid of uids) {
        const rbAmount = await getRemainingBalanceAmount(currentUser.uid, uid);
        if (Math.abs(rbAmount) > 0.01) {
          rbMap[uid] = rbAmount;
        }
      }
      setRemainingBalances(rbMap);
    } catch (err) {
      console.error('Error settling up:', err);
      toast.error('Failed to settle up');
    } finally {
      setSettlingUp(false);
    }
  };

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
      <Spinner size={32} color="var(--primary)" />
    </div>
  );

  return (
    <div style={{ padding: '16px', paddingBottom: '100px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Welcome back,</p>
          <h1 style={{ fontSize: '22px', fontWeight: 800 }}>{userProfile?.name?.split(' ')[0] || 'Friend'} 👋</h1>
        </div>
        <button onClick={() => navigate('/profile')} style={{ border: 'none', background: 'none', cursor: 'pointer' }}>
          <Avatar name={userProfile?.name || 'U'} color={userProfile?.avatarColor} size={44} />
        </button>
      </div>

      {/* Test Button (REMOVE AFTER TESTING) */}
      <div style={{ marginBottom: '16px' }}>
        <Button onClick={handleTestCreateRemainingBalance} size="small" style={{ fontSize: '12px', padding: '8px 12px' }}>
          🧪 Test RB: Create 150 for first friend
        </Button>
      </div>

      {/* Balance Summary Card */}
      <Card style={{
        background: 'linear-gradient(135deg, #E8F9EB 0%, #F5FBF2 100%)',
        border: '1px solid var(--border)', marginBottom: '20px', padding: '24px',
      }}>
        <div style={{ display: 'flex', gap: '24px' }}>
          <div style={{ flex: 1 }}>
            <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '4px' }}>Total Settlement</p>
            <p style={{ color: 'var(--primary)', fontWeight: 800, fontSize: '22px' }}>
              {formatCurrency(totalOwed)}
            </p>
          </div>
          <div style={{ width: '1px', background: 'var(--border)' }} />
          <div style={{ flex: 1 }}>
            <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '4px' }}>Total Payment</p>
            <p style={{ color: 'var(--danger)', fontWeight: 800, fontSize: '22px' }}>
              {formatCurrency(totalOwes)}
            </p>
          </div>
        </div>
      </Card>

      {/* Balances List */}
      {Object.keys(balances).length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <h3 style={{ fontWeight: 700, marginBottom: '12px', fontSize: '15px' }}>Balances</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {Object.entries(balances).map(([uid, amount]) => {
              const u = userMap[uid];
              if (!u || Math.abs(amount) < 0.01) return null;
              const owesMe = amount > 0;
              const isAutoSettled = autoSettledFriends[uid];
              const autoSettleType = isAutoSettled?.type; // 'blue' or 'green'
              
              return (
                <Card 
                  key={uid} 
                  style={{ 
                    padding: '14px',
                    opacity: isAutoSettled ? 1 : 1,
                    transition: 'opacity 0.4s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                    <Avatar name={u.name} color={u.avatarColor} size={42} />
                    <div style={{ flex: 1 }}>
                      <p style={{ fontWeight: 600, fontSize: '15px', cursor: 'pointer' }} onClick={() => navigate(`/friends/${uid}`)}>
                        {u.name}
                      </p>
                      {isAutoSettled ? (
                        <>
                          <p style={{ 
                            fontSize: '12px', 
                            color: autoSettleType === 'blue' ? '#2196F3' : '#2ECC71',
                            fontWeight: 600,
                          }}>
                            {isAutoSettled.message}
                          </p>
                          {remainingBalances[uid] && Math.abs(remainingBalances[uid]) > 0.01 && (
                            <p style={{ fontSize: '12px', color: '#2196F3', marginTop: '4px' }}>
                              Remaining: {formatCurrency(Math.abs(remainingBalances[uid]))}
                            </p>
                          )}
                        </>
                      ) : (
                        <>
                          <p style={{ fontSize: '12px', color: owesMe ? 'var(--primary)' : 'var(--danger)' }}>
                            {owesMe ? 'Settlement' : 'Payment'}
                          </p>
                          {remainingBalances[uid] && Math.abs(remainingBalances[uid]) > 0.01 && (
                            <p style={{ fontSize: '12px', color: '#2196F3', marginTop: '4px' }}>
                              Remaining: {formatCurrency(Math.abs(remainingBalances[uid]))}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                    <div style={{
                      fontWeight: 800, fontSize: '16px',
                      color: isAutoSettled ? (autoSettleType === 'blue' ? '#2196F3' : '#2ECC71') : (owesMe ? 'var(--primary)' : 'var(--danger)'),
                    }}>
                      {isAutoSettled ? 'SETTLED' : formatCurrency(amount)}
                    </div>
                  </div>
                  {!isAutoSettled && (
                    <Button
                      onClick={() => {
                        setSettleUserData({ uid, name: u.name, amount, owesMe });
                        setSettleAmount(formatCurrency(Math.abs(amount)).replace(/[^\d.]/g, ''));
                        setShowSettleModal(true);
                      }}
                      variant="outline"
                      size="sm"
                      fullWidth
                      style={{
                        color: owesMe ? 'var(--primary)' : 'var(--danger)',
                        borderColor: owesMe ? 'var(--primary)' : 'var(--danger)',
                      }}
                    >
                      Settle Up
                    </Button>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Recent Expenses */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          <h3 style={{ fontWeight: 700, fontSize: '15px' }}>Recent Expenses</h3>
          <button onClick={() => navigate('/activity')} style={{
            color: 'var(--primary)', fontSize: '13px', fontWeight: 600,
            background: 'none', border: 'none', cursor: 'pointer',
          }}>View all</button>
        </div>
        {expenses.length === 0 ? (
          <EmptyState emoji="🧾" title="No expenses yet"
            subtitle="Add your first expense to start tracking"
            action={<Button onClick={() => navigate('/expenses/new')}>Add Expense</Button>} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {expenses.map(exp => {
              const cat = EXPENSE_CATEGORIES.find(c => c.value === exp.category);
              const myShare = exp.splits?.[currentUser.uid] || 0;
              const iPaid = exp.paidBy === currentUser.uid;
              const myNet = iPaid ? exp.amount - myShare : -myShare;
              return (
                <Card key={exp.id} onClick={() => navigate(`/expenses/${exp.id}`)} style={{ padding: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: 44, height: 44, borderRadius: '12px',
                      background: 'var(--bg-card2)', display: 'flex',
                      alignItems: 'center', justifyContent: 'center', fontSize: '22px',
                    }}>
                      {cat?.emoji || '📦'}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontWeight: 600, fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {exp.description}
                      </p>
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {exp.date ? format(new Date(exp.date), 'MMM d') : ''}
                        {' · '}
                        {formatCurrency(exp.amount)}
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p style={{
                        fontWeight: 700, fontSize: '14px',
                        color: myNet > 0 ? 'var(--primary)' : 'var(--danger)',
                      }}>
                        {myNet > 0 ? '+' : ''}{formatCurrency(myNet)}
                      </p>
                      <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {iPaid ? 'you paid' : 'you owe'}
                      </p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Settle Up Modal */}
      <Modal 
        open={showSettleModal} 
        onClose={() => {
          setShowSettleModal(false);
          setSettleAmount('');
          setSettleUserData(null);
        }}
        title="Settle Up"
      >
        <div style={{ paddingBottom: '20px' }}>
          {settleUserData && (
            <>
              <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '16px' }}>
                {settleUserData.owesMe 
                  ? `${settleUserData.name} owes you ${formatCurrency(Math.abs(settleUserData.amount))}` 
                  : `You owe ${settleUserData.name} ${formatCurrency(Math.abs(settleUserData.amount))}`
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

              {settleAmount && parseFloat(settleAmount) > Math.abs(settleUserData.amount) + 0.01 && (
                <p style={{ fontSize: '12px', color: '#2196F3', marginBottom: '16px' }}>
                  💡 Paying more than owed will create a Remaining Balance
                </p>
              )}

              <div style={{ display: 'flex', gap: '12px' }}>
                <Button
                  onClick={() => {
                    setShowSettleModal(false);
                    setSettleAmount('');
                    setSettleUserData(null);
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
            </>
          )}
        </div>
      </Modal>

      {/* Auto-Settle Toast */}
      <Toast 
        message={autoSettleToast.message}
        color={autoSettleToast.color}
        visible={autoSettleToast.visible}
      />
    </div>
  );
};
