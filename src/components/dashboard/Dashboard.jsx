// src/components/dashboard/Dashboard.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { getUserBalances } from '../../services/expenseService';
import { getUserExpenses } from '../../services/expenseService';
import { recordSettlement, getPartialPaymentInfo } from '../../services/settlementService';
import { getRemainingBalanceAmount, createRemainingBalance } from '../../services/remainingBalanceService';
import { getUserById } from '../../services/userService';
import { formatCurrency } from '../../utils/balanceCalculator';
import { Avatar, Card, Spinner, EmptyState, Button, Modal, Input, Toast } from '../common/UI';
import { EXPENSE_CATEGORIES } from '../../utils/balanceCalculator';
import { format } from 'date-fns';
import { ExpenseLinks } from '../common/ExpenseLinks';

export const Dashboard = () => {
  const { userProfile, currentUser } = useAuth();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [balances, setBalances] = useState({});
  const [payments, setPayments] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [remainingBalances, setRemainingBalances] = useState({});
  const [partialPayments, setPartialPayments] = useState({}); // { 'uid': { remaining, settlementId } }
  const [expenses, setExpenses] = useState([]);
  const [userMap, setUserMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [settleUserData, setSettleUserData] = useState(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settlingUp, setSettlingUp] = useState(false);
  const [autoSettledFriends, setAutoSettledFriends] = useState({});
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
        
        // Separate payments and settlements
        const paymentsArr = [];
        const settlementsArr = [];
        Object.entries(bals).forEach(([uid, balanceData]) => {
          if (balanceData.amount < 0) {
            paymentsArr.push({ uid, ...balanceData, type: 'payment' });
          } else if (balanceData.amount > 0) {
            settlementsArr.push({ uid, ...balanceData, type: 'settlement' });
          }
        });
        
        // Fetch group settlements
        const receiverQuery = query(
          collection(db, 'settlements'),
          where('receiverId', '==', currentUser.uid),
          where('groupId', '!=', null)
        );
        
        const receiverSnap = await getDocs(receiverQuery);
        
        const groupSettlements = receiverSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
        // Merge group settlements into settlements array
        settlementsArr.push(...groupSettlements);
        
        // Sort by newest first
        paymentsArr.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        settlementsArr.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        
        setPayments(paymentsArr);
        setSettlements(settlementsArr);
        
        // Fetch remaining balances for each friend
        const rbMap = {};
        const autoSettledMap = {};
        const partialPaymentMap = {};
        const friendUids = Object.keys(bals);
        for (const uid of friendUids) {
          const rbAmount = await getRemainingBalanceAmount(currentUser.uid, uid);
          if (Math.abs(rbAmount) > 0.01) {
            rbMap[uid] = rbAmount;
          }
          
          // Check for auto-settle conditions
          const balanceData = bals[uid];
          const debtAmount = Math.abs(balanceData?.amount || 0);
          
          // Case 1: Remaining balance covers the debt
          if (rbAmount >= debtAmount + 0.01 && debtAmount > 0.01) {
            autoSettledMap[uid] = { type: 'blue', message: 'Auto Settled' };
          }
          // Case 2: Debt is zero or near-zero but remaining balance exists (reverse expense netting)
          else if (debtAmount <= 0.01 && rbAmount > 0.01) {
            autoSettledMap[uid] = { type: 'green', message: 'Auto Settled' };
          }
          
          // Check for partial payments (this user owes me or I owe them)
          if (balanceData.amount > 0) {
            // This user owes me - check if they partially paid
            const partialInfo = await getPartialPaymentInfo(uid, currentUser.uid);
            if (partialInfo) {
              partialPaymentMap[uid] = partialInfo;
            }
          } else if (balanceData.amount < 0) {
            // I owe this user - check if I partially paid
            const partialInfo = await getPartialPaymentInfo(currentUser.uid, uid);
            if (partialInfo) {
              partialPaymentMap[uid] = partialInfo;
            }
          }
        }
        setRemainingBalances(rbMap);
        setAutoSettledFriends(autoSettledMap);
        setPartialPayments(partialPaymentMap);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [currentUser]);

  const totalOwed = Object.values(balances).filter(v => v.amount > 0).reduce((a, b) => a + b.amount, 0);
  const totalOwes = Math.abs(Object.values(balances).filter(v => v.amount < 0).reduce((a, b) => a + b.amount, 0));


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

      const result = await recordSettlement({ payerId, receiverId, amount: amountPaid, exactOwed });
      
      // Show different toast based on partial vs full settlement
      if (result.isPartial) {
        toast.custom((t) => (
          <div style={{
            background: '#FEF3C7',
            border: '1px solid #F59E0B',
            borderRadius: '8px',
            padding: '14px',
            color: '#92400E',
            fontSize: '14px',
            fontWeight: 600,
          }}>
            ⚠️ Partial payment recorded. {formatCurrency(result.remaining)} still remaining.
          </div>
        ));
      } else {
        toast.success('✅ Fully settled!');
      }
      
      setShowSettleModal(false);
      setSettleAmount('');
      
      // Refresh balances and expenses
      const [bals, exps] = await Promise.all([
        getUserBalances(currentUser.uid),
        getUserExpenses(currentUser.uid),
      ]);
      setBalances(bals);
      setExpenses(exps.slice(0, 10));
      
      // Refresh remaining balances and partial payment info
      const rbMap = {};
      const partialPaymentMap = {};
      const uids = Object.keys(bals);
      for (const uid of uids) {
        const rbAmount = await getRemainingBalanceAmount(currentUser.uid, uid);
        if (Math.abs(rbAmount) > 0.01) {
          rbMap[uid] = rbAmount;
        }
        
        const balanceData = bals[uid];
        if (balanceData.amount > 0) {
          const partialInfo = await getPartialPaymentInfo(uid, currentUser.uid);
          if (partialInfo) {
            partialPaymentMap[uid] = partialInfo;
          }
        } else if (balanceData.amount < 0) {
          const partialInfo = await getPartialPaymentInfo(currentUser.uid, uid);
          if (partialInfo) {
            partialPaymentMap[uid] = partialInfo;
          }
        }
      }
      setRemainingBalances(rbMap);
      setPartialPayments(partialPaymentMap);
      setSettleUserData(null);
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
    <div style={{ padding: '16px', paddingBottom: isMobile ? '100px' : '0px' }}>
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

      {/* Balances List - Split Payments and Settlements */}
      {(payments.length > 0 || settlements.length > 0) && (
        <div style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {/* Payments Section */}
            {payments.length > 0 && (
              <>
                <h3 style={{ fontWeight: 700, marginBottom: '12px', fontSize: '15px', color: 'var(--danger)' }}>Pay</h3>
                {payments.map(paymentData => {
                  const uid = paymentData.uid;
                  const balanceData = paymentData;
                  const u = userMap[uid];
                  if (!u || Math.abs(balanceData.amount) < 0.01) return null;
                  const owesMe = balanceData.amount > 0;
                  const isAutoSettled = autoSettledFriends[uid];
                  // eslint-disable-next-line no-unused-vars
                  const autoSettleType = isAutoSettled?.type;
                  const partialPayment = partialPayments[uid];
                  let daysLate = 0;
                  if (balanceData.expenseDate) {
                    const expenseDate = new Date(balanceData.expenseDate);
                    const today = new Date();
                    const diffMs = today.getTime() - expenseDate.getTime();
                    daysLate = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                  }
                  return (
                    <Card key={uid + 'payment'} style={{ padding: '14px', borderLeft: '4px solid var(--danger)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                        <Avatar name={u.name} color={u.avatarColor} size={42} />
                        <div style={{ flex: 1 }}>
                          <p style={{ fontWeight: 600, fontSize: '15px', cursor: 'pointer' }} onClick={() => navigate(`/friends/${uid}`)}>
                            {u.name}
                          </p>
                          <ExpenseLinks
                            expenseLinks={balanceData.expenseLinks || []}
                            totalAmount={balanceData.amount}
                            color="var(--danger)"
                            showTotal={true}
                          />
                          {partialPayment && (
                            <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--danger)', marginTop: '4px' }}>
                              ⚠️ Partially paid — {formatCurrency(partialPayment.remaining)} remaining
                            </p>
                          )}
                          {daysLate > 0 && !owesMe && (
                            <p style={{ fontSize: '12px', color: 'var(--danger)', marginTop: '2px' }}>
                              You are late {daysLate} day{daysLate !== 1 ? 's' : ''}
                            </p>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                          <div style={{ fontWeight: 800, fontSize: '16px', color: 'var(--danger)' }}>
                            {formatCurrency(Math.abs(balanceData.amount))}
                          </div>
                          {!owesMe && (
                            <Button
                              onClick={() => {
                                setSettleUserData({ uid, name: u.name, amount: balanceData.amount, owesMe });
                                setSettleAmount(formatCurrency(Math.abs(balanceData.amount)).replace(/[^\d.]/g, ''));
                                setShowSettleModal(true);
                              }}
                              variant="outline"
                              size="sm"
                              style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }}
                            >
                              Settle Up
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </>
            )}
            
            {/* Settlements Section */}
            {settlements.length > 0 && (
              <>
                <h3 style={{ fontWeight: 700, marginBottom: '12px', fontSize: '15px', marginTop: payments.length > 0 ? '16px' : '0px', color: '#2ECC71' }}>Settle</h3>
                {settlements.map((settlementData, idx) => {
                  const uid = settlementData.uid;
                  const balanceData = settlementData;
                  const u = uid ? userMap[uid] : null;
                  if (uid && (!u || Math.abs(balanceData.amount) < 0.01)) return null;
                  // eslint-disable-next-line no-unused-vars
                  const owesMe = balanceData.amount > 0;
                  const isAutoSettled = uid ? autoSettledFriends[uid] : false;
                  // eslint-disable-next-line no-unused-vars
                  const autoSettleType = isAutoSettled?.type;
                  const partialPayment = uid ? partialPayments[uid] : null;
                  // eslint-disable-next-line no-unused-vars
                  let daysLate = 0;
                  if (balanceData.expenseDate) {
                    const expenseDate = new Date(balanceData.expenseDate);
                    const today = new Date();
                    const diffMs = today.getTime() - expenseDate.getTime();
                    daysLate = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                  }
                  return (
                    <Card key={uid ? uid + 'settlement' : 'group-' + idx} style={{ padding: '14px', borderLeft: '4px solid #2ECC71' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                        {u && <Avatar name={u.name} color={u.avatarColor} size={42} />}
                        <div style={{ flex: 1 }}>
                          <p style={{ fontWeight: 600, fontSize: '15px', cursor: 'pointer' }} onClick={() => uid && navigate(`/friends/${uid}`)}>
                            {u?.name || 'Group Settlement'}
                          </p>
                          {isAutoSettled ? (
                            <p style={{ fontSize: '12px', color: '#2ECC71', fontWeight: 600 }}>
                              {isAutoSettled.message}
                            </p>
                          ) : (
                            <>
                              <ExpenseLinks
                                expenseLinks={balanceData.expenseLinks || []}
                                totalAmount={balanceData.amount}
                                color="var(--primary)"
                                showTotal={true}
                              />
                              {partialPayment && (
                                <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--danger)', marginTop: '4px' }}>
                                  ⚠️ Partially paid — pay{formatCurrency(partialPayment.remaining)} to settle
                                </p>
                              )}
                            </>
                          )}
                        </div>
                        <div style={{ fontWeight: 800, fontSize: '16px', color: isAutoSettled ? '#2ECC71' : 'var(--primary)' }}>
                          {isAutoSettled ? 'SETTLED' : formatCurrency(balanceData.amount)}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}

      {/* Old Display - Keep for backward compatibility */}
      {Object.keys(balances).length > 0 && false && (
        <div style={{ marginBottom: '24px', display: 'none' }}>
          <h3 style={{ fontWeight: 700, marginBottom: '12px', fontSize: '15px' }}>Balances (Old)</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {Object.entries(balances).map(([uid, balanceData]) => {
              const u = userMap[uid];
              if (!u || Math.abs(balanceData.amount) < 0.01) return null;
              const owesMe = balanceData.amount > 0;
              const isAutoSettled = autoSettledFriends[uid];
              const autoSettleType = isAutoSettled?.type; // 'blue' or 'green'
              const partialPayment = partialPayments[uid];
              
              // Calculate days since expense
              let daysLate = 0;
              if (balanceData.expenseDate) {
                const expenseDate = balanceData.expenseDate.toDate ? balanceData.expenseDate.toDate() : new Date(balanceData.expenseDate);
                const today = new Date();
                daysLate = Math.floor((today - expenseDate) / (1000 * 60 * 60 * 24));
              }
              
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
                          <p style={{ fontSize: '12px', color: partialPayment ? 'var(--danger)' : (owesMe ? 'var(--primary)' : 'var(--danger)') }}>
                            {balanceData.description || (owesMe ? 'Settlement' : 'Payment')}
                          </p>
                          {partialPayment && (
                            <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--danger)', marginTop: '4px' }}>
                              ⚠️ Partially paid — {formatCurrency(partialPayment.remaining)} remaining. Pay full amount to settle.
                            </p>
                          )}
                          {daysLate > 0 && !owesMe && (
                            <p style={{ fontSize: '12px', color: 'var(--danger)', marginTop: '2px' }}>
                              You are late {daysLate} day{daysLate !== 1 ? 's' : ''}
                            </p>
                          )}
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
                      color: isAutoSettled ? (autoSettleType === 'blue' ? '#2196F3' : '#2ECC71') : (partialPayment ? 'var(--danger)' : (owesMe ? 'var(--primary)' : 'var(--danger)')),
                    }}>
                      {isAutoSettled ? 'SETTLED' : formatCurrency(balanceData.amount)}
                    </div>
                  </div>
                  {!isAutoSettled && !owesMe && (
                    <Button
                      onClick={() => {
                        setSettleUserData({ uid, name: u.name, amount: balanceData.amount, owesMe });
                        setSettleAmount(formatCurrency(Math.abs(balanceData.amount)).replace(/[^\d.]/g, ''));
                        setShowSettleModal(true);
                      }}
                      variant="outline"
                      size="sm"
                      fullWidth
                      style={{
                        color: 'var(--danger)',
                        borderColor: 'var(--danger)',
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
                        ...(exp.isSettled === true ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : {}),
                      }}>
                        {myNet > 0 ? '+' : ''}{formatCurrency(myNet)}
                      </p>
                      <p style={{ fontSize: '11px', marginTop: '2px', ...(exp.isSettled === true ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : { color: 'var(--text-muted)' }) }}>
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
