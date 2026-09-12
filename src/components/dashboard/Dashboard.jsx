// src/components/dashboard/Dashboard.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { getUserBalances, getUserExpenses } from '../../services/expenseService';
import {
  recordSettlement,
  getPartialPaymentInfo,
  getIncomingSettlementRequests,
  getGroupSettlementsReceivedByUser,
  requestBalanceSettlement,
  sendBalanceReminder,
  markBalanceAsPaid,
} from '../../services/settlementService';
import { getRemainingBalanceAmount, createRemainingBalance } from '../../services/remainingBalanceService';
import { getUserById } from '../../services/userService';
import { formatCurrency } from '../../utils/balanceCalculator';
import { Avatar, Card, Spinner, EmptyState, Button, Modal, Input, Toast, Badge } from '../common/UI';
import { EXPENSE_CATEGORIES } from '../../utils/balanceCalculator';
import { format, differenceInDays, isToday } from 'date-fns';
import { ExpenseLinks } from '../common/ExpenseLinks';
import { collection, query, where, onSnapshot, getDocs, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { AlertCircle, X } from 'lucide-react';

export const Dashboard = () => {
  const { userProfile, currentUser, currencySymbol } = useAuth();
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
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [actionLoading, setActionLoading] = useState({});

  // Loss-framed banner state for settle_request notifications
  const [settleRequestNotifs, setSettleRequestNotifs] = useState([]);
  const [dismissedBannerIds, setDismissedBannerIds] = useState(new Set());

  // Listen to unread settle_request notifications for creditor banner
  useEffect(() => {
    if (!currentUser) return;
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', currentUser.uid),
      where('type', '==', 'settle_request'),
      where('read', '==', false)
    );
    const unsubscribe = onSnapshot(q, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setSettleRequestNotifs(list);
    });
    return () => unsubscribe();
  }, [currentUser]);

  // Client-side auto-reminder check on mount (daysSinceExpense >= 3 and no reminder sent yet)
  useEffect(() => {
    const runAutoReminderCheck = async () => {
      if (!currentUser) return;
      try {
        const balQ = query(
          collection(db, 'balances'),
          where('creditorId', '==', currentUser.uid),
          where('isSettled', '==', false)
        );
        const snap = await getDocs(balQ);
        const today = new Date();

        for (const d of snap.docs) {
          const bal = d.data();
          const lastAuto = bal.lastAutoReminderAt;
          const lastReminded = bal.lastRemindedAt;
          
          if (!lastAuto && !lastReminded && bal.createdAt) {
            const expDate = bal.createdAt.toDate
              ? bal.createdAt.toDate()
              : new Date(bal.createdAt.seconds ? bal.createdAt.seconds * 1000 : bal.createdAt);
            const daysSinceExpense = differenceInDays(today, expDate);

            if (daysSinceExpense >= 3) {
              await sendBalanceReminder({
                balanceId: d.id,
                creditorUid: currentUser.uid,
                debtorUid: bal.debtorId,
                amount: bal.amount,
                creditorName: userProfile?.name || currentUser.displayName || 'Someone',
                isAutomatic: true,
                currency: currencySymbol || 'LKR',
              });
              await updateDoc(doc(db, 'balances', d.id), {
                lastAutoReminderAt: serverTimestamp(),
              });
            }
          }
        }
      } catch (err) {
        console.error('Error running auto reminder check:', err);
      }
    };

    runAutoReminderCheck();
  }, [currentUser, userProfile]);

  const reloadData = async () => {
    if (!currentUser) return;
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

      // Separate payments and settlements
      const paymentsArr = [];
      const settlementsArr = [];
      Object.entries(bals).forEach(([uid, balanceData]) => {
        if (balanceData.amount < 0) {
          // If debtor has pending settle request, remove from debtor's Dashboard settle section
          if (balanceData.settleRequestStatus !== 'pending') {
            paymentsArr.push({ uid, ...balanceData, type: 'payment' });
          }
        } else if (balanceData.amount > 0) {
          settlementsArr.push({ uid, ...balanceData, type: 'settlement' });
        }
      });
      
      // Fetch group settlements via service layer (avoids direct inequality query on groupId)
      const groupSettlements = await getGroupSettlementsReceivedByUser(currentUser.uid);
      
      // Fetch user profiles for group settlement payers (payerId) not already in map
      const missingPayerIds = [...new Set(
        groupSettlements.map(s => s.payerId).filter(id => id && !map[id])
      )];
      if (missingPayerIds.length > 0) {
        const payerUsers = await Promise.all(missingPayerIds.map(id => getUserById(id)));
        payerUsers.filter(Boolean).forEach(u => { map[u.id] = u; });
      }
      setUserMap(map);
      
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
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    }
  };

  const location = useLocation();

  useEffect(() => {
    if (!currentUser) return;
    setLoading(true);
    reloadData().finally(() => setLoading(false));
  }, [currentUser]);

  // After data loads, honour the hash from notification navigation
  useEffect(() => {
    if (loading) return;
    const hash = location.hash; // e.g. #balance-xyz
    if (!hash) return;

    setTimeout(() => {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.style.transition = 'box-shadow 0.3s ease';
        el.style.boxShadow = '0 0 0 3px var(--primary)';
        setTimeout(() => { el.style.boxShadow = ''; }, 2000);
      }
    }, 100);
  }, [loading, location.hash]);

  const isBalanceRemindedToday = (balanceData) => {
    if (!balanceData?.lastRemindedAt) return false;
    const date = balanceData.lastRemindedAt.toDate
      ? balanceData.lastRemindedAt.toDate()
      : new Date(balanceData.lastRemindedAt.seconds ? balanceData.lastRemindedAt.seconds * 1000 : balanceData.lastRemindedAt);
    return isToday(date);
  };

  const handleBannerMarkAsPaid = async (notif) => {
    setActionLoading(prev => ({ ...prev, [notif.id]: true }));
    try {
      const balanceId = notif.relatedBalanceId;
      const debtorId = notif.senderUid;
      const amount = notif.amount;
      const creditorName = userProfile?.name || currentUser.displayName || 'Someone';
      const debtorName = notif.senderName || 'Someone';

      if (balanceId) {
        await markBalanceAsPaid({
          balanceId,
          debtorId,
          creditorId: currentUser.uid,
          amount,
          creditorName,
          debtorName,
          currency: notif.currency || currencySymbol || 'LKR',
        });
      } else {
        await recordSettlement({
          payerId: debtorId,
          receiverId: currentUser.uid,
          amount: parseFloat(amount),
          exactOwed: parseFloat(amount),
          note: 'Marked as paid from notification banner',
        });
      }

      await updateDoc(doc(db, 'notifications', notif.id), { read: true });
      toast.success('Payment confirmed & marked as paid! ✅');
      await reloadData();
    } catch (err) {
      console.error('Error confirming banner payment:', err);
      toast.error('Failed to mark as paid');
    } finally {
      setActionLoading(prev => ({ ...prev, [notif.id]: false }));
    }
  };

  const handleSettleRequest = async (paymentData) => {
    if (!paymentData.balanceDocId) {
      toast.error('Balance document not found');
      return;
    }
    const uid = paymentData.uid;
    setActionLoading(prev => ({ ...prev, [uid + '_request']: true }));
    try {
      const targetUser = userMap[uid];
      await requestBalanceSettlement({
        balanceId: paymentData.balanceDocId,
        debtorUid: currentUser.uid,
        creditorUid: uid,
        amount: Math.abs(paymentData.amount),
        debtorName: userProfile?.name || currentUser.displayName || 'Someone',
        creditorName: targetUser?.name || 'Someone',
        currency: currencySymbol || 'LKR',
      });
      toast.success('Settle request sent to creditor!');
      await reloadData();
    } catch (err) {
      console.error('Error sending settle request:', err);
      toast.error('Failed to send settle request');
    } finally {
      setActionLoading(prev => ({ ...prev, [uid + '_request']: false }));
    }
  };

  const handleSendReminder = async (settlementData) => {
    if (!settlementData.balanceDocId) {
      toast.error('Balance record not found');
      return;
    }
    const uid = settlementData.uid;

    if (isBalanceRemindedToday(settlementData)) {
      toast('Reminder already sent today. You can remind again tomorrow.', { icon: '⏳' });
      return;
    }

    setActionLoading(prev => ({ ...prev, [uid + '_remind']: true }));
    try {
      const debtor = userMap[uid];
      await sendBalanceReminder({
        balanceId: settlementData.balanceDocId,
        creditorUid: currentUser.uid,
        debtorUid: uid,
        amount: Math.abs(settlementData.amount),
        creditorName: userProfile?.name || currentUser.displayName || 'Someone',
        debtorName: debtor?.name || 'Someone',
        currency: currencySymbol || 'LKR',
      });
      toast.success('Reminder sent');
      await reloadData();
    } catch (err) {
      console.error('Error sending reminder:', err);
      toast.error('Failed to send reminder');
    } finally {
      setActionLoading(prev => ({ ...prev, [uid + '_remind']: false }));
    }
  };

  const handleMarkAsPaid = async (settlementData) => {
    if (!settlementData.balanceDocId) {
      toast.error('Balance record not found');
      return;
    }
    const uid = settlementData.uid;
    setActionLoading(prev => ({ ...prev, [uid + '_paid']: true }));
    try {
      const debtor = userMap[uid];
      await markBalanceAsPaid({
        balanceId: settlementData.balanceDocId,
        debtorId: uid,
        creditorId: currentUser.uid,
        amount: Math.abs(settlementData.amount),
        creditorName: userProfile?.name || currentUser.displayName || 'Someone',
        debtorName: debtor?.name || 'Someone',
        groupId: settlementData.groupId || null,
        currency: currencySymbol || 'LKR',
      });
      toast.success('Payment confirmed & balance marked as paid!');
      await reloadData();
    } catch (err) {
      console.error('Error marking as paid:', err);
      toast.error('Failed to mark as paid');
    } finally {
      setActionLoading(prev => ({ ...prev, [uid + '_paid']: false }));
    }
  };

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

      

      {/* Loss-framed Banner for Unread Settle Requests */}
      {settleRequestNotifs
        .filter(notif => !dismissedBannerIds.has(notif.id))
        .map(notif => {
          const bannerAmount = notif.amount != null ? `${notif.currency || currencySymbol || 'LKR'} ${Number(notif.amount).toFixed(2)}` : 'Payment';
          const sender = notif.senderName || 'A friend';
          return (
            <div
              key={notif.id}
              style={{
                background: '#FEF2F2',
                border: '1px solid #F87171',
                borderRadius: '10px',
                padding: '12px 16px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                boxShadow: '0 2px 4px rgba(220, 38, 38, 0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                <AlertCircle size={22} color="#DC2626" style={{ flexShrink: 0 }} />
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#991B1B', lineHeight: '1.4' }}>
                  <strong>{bannerAmount}</strong> waiting to be confirmed. <strong>{sender}</strong> paid you. Mark now.
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <Button
                  size="sm"
                  onClick={() => handleMarkAsPaid({
                    uid: notif.senderUid,
                    balanceDocId: notif.relatedBalanceId,
                    notificationId: notif.id,
                  })}
                  loading={actionLoading[notif.senderUid + '_paid']}
                  style={{
                    background: '#16A34A',
                    color: '#FFFFFF',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    border: 'none',
                  }}
                >
                  Mark as Paid
                </Button>
                <button
                  onClick={() => setDismissedBannerIds(prev => new Set([...prev, notif.id]))}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#991B1B',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '4px',
                  }}
                  title="Dismiss banner"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
          );
        })}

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
                  const partialPayment = partialPayments[uid];
                  let daysLate = 0;
                  if (balanceData.expenseDate) {
                    const expenseDate = new Date(balanceData.expenseDate);
                    const today = new Date();
                    const diffMs = today.getTime() - expenseDate.getTime();
                    daysLate = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                  }
                  return (
                    <Card
                      id={`balance-${balanceData.balanceDocId || uid}`}
                      key={uid + 'payment'}
                      style={{ padding: '14px', borderLeft: '4px solid var(--danger)' }}
                    >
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
                              onClick={() => handleSettleRequest(paymentData)}
                              loading={actionLoading[uid + '_request']}
                              size="sm"
                              style={{
                                background: '#EA580C',
                                color: '#FFFFFF',
                                borderRadius: '6px',
                                padding: '8px 14px',
                                border: 'none',
                                fontWeight: 700,
                              }}
                            >
                              Settle Request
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
                  const owesMe = balanceData.amount > 0;
                  const isAutoSettled = uid ? autoSettledFriends[uid] : false;
                  const partialPayment = uid ? partialPayments[uid] : null;
                  const isPending = balanceData.settleRequestStatus === 'pending';

                  // Check reminder throttle (once per calendar day, resets midnight)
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
                      console.error('Error checking reminder throttle date:', e);
                    }
                  }

                  return (
                    <Card
                      id={`balance-${balanceData.balanceDocId || uid || idx}`}
                      key={uid ? uid + 'settlement' : 'group-' + idx}
                      style={{ padding: '14px', borderLeft: '4px solid #2ECC71' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                        {u && <Avatar name={u.name} color={u.avatarColor} size={42} />}
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <p style={{ fontWeight: 600, fontSize: '15px', cursor: 'pointer', margin: 0 }} onClick={() => uid && navigate(`/friends/${uid}`)}>
                              {u?.name || 'Group Settlement'}
                            </p>
                            {isPending && (
                              <Badge color="#EA580C" bg="#FFF7ED">Pending</Badge>
                            )}
                          </div>
                          {isAutoSettled ? (
                            <p style={{ fontSize: '12px', color: '#2ECC71', fontWeight: 600, marginTop: '4px' }}>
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
                                  ⚠️ Partially paid — pay {formatCurrency(partialPayment.remaining)} to settle
                                </p>
                              )}
                            </>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                          <div style={{ fontWeight: 800, fontSize: '16px', color: isAutoSettled ? '#2ECC71' : 'var(--primary)' }}>
                            {isAutoSettled ? 'SETTLED' : formatCurrency(balanceData.amount)}
                          </div>
                          
                          {/* Actions for creditor */}
                          {!isAutoSettled && uid && (
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                              {isPending ? (
                                <Button
                                  onClick={() => handleMarkAsPaid(settlementData)}
                                  loading={actionLoading[uid + '_paid']}
                                  size="sm"
                                  style={{
                                    background: '#16A34A',
                                    color: '#FFFFFF',
                                    borderRadius: '6px',
                                    padding: '8px 12px',
                                    border: 'none',
                                    fontWeight: 700,
                                  }}
                                >
                                  Mark as Paid
                                </Button>
                              ) : (
                                <>
                                  <Button
                                    onClick={() => handleSendReminder(settlementData)}
                                    disabled={reminderDisabled}
                                    loading={actionLoading[uid + '_remind']}
                                    size="sm"
                                    style={{
                                      background: reminderDisabled ? '#94A3B8' : '#2563EB',
                                      color: '#FFFFFF',
                                      borderRadius: '6px',
                                      padding: '8px 12px',
                                      border: 'none',
                                      fontWeight: 700,
                                      opacity: reminderDisabled ? 0.7 : 1,
                                    }}
                                  >
                                    Remind
                                  </Button>
                                  <Button
                                    onClick={() => {
                                      setSettleUserData({ uid, name: u.name, amount: balanceData.amount, owesMe: true });
                                      setSettleAmount(formatCurrency(Math.abs(balanceData.amount)).replace(/[^\d.]/g, ''));
                                      setShowSettleModal(true);
                                    }}
                                    size="sm"
                                    style={{
                                      background: 'var(--primary)',
                                      color: '#FFFFFF',
                                      borderRadius: '6px',
                                      padding: '8px 12px',
                                      border: 'none',
                                      fontWeight: 700,
                                    }}
                                  >
                                    Settle Up
                                  </Button>
                                </>
                              )}
                            </div>
                          )}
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
