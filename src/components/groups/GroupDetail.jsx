import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { getGroup, getGroupExpenses, addMemberToGroup, removeMemberFromGroup } from '../../services/groupService';
import { getUsersByIds } from '../../services/userService';
import { recordSettlement } from '../../services/settlementService';
import { getGroupInviteLink, createGroupInvite } from '../../services/inviteService';
import { simplifyDebts, formatCurrency, EXPENSE_CATEGORIES } from '../../utils/balanceCalculator';
import { Card, Avatar, Button, Badge, Spinner, EmptyState, Modal, Input, PageHeader } from '../common/UI';
import { SingleExpenseLink, ExpenseLinks } from '../common/ExpenseLinks';
import { UserSearch } from '../common/UserSearch';
import { format } from 'date-fns';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Trash2, UserPlus, BarChart3, PieChart, TrendingUp, LineChart, Zap } from 'lucide-react';


export const GroupDetail = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, currencySymbol } = useAuth();

  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [members, setMembers] = useState([]);
  const [creators, setCreators] = useState({});
  const [balances, setBalances] = useState({});
  const [transactions, setTransactions] = useState([]);
  const [unsettledBalances, setUnsettledBalances] = useState([]);
  const [settledBalances, setSettledBalances] = useState([]);
  const [inviteLink, setInviteLink] = useState(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('expenses');
  const [settleModal, setSettleModal] = useState(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settling, setSettling] = useState(false);
  const [timePeriod, setTimePeriod] = useState('weekly');

  // Member Management State
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [removingMember, setRemovingMember] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [addingMember, setAddingMember] = useState(false);

  const isCreator = Boolean(currentUser?.uid && group?.createdBy && currentUser.uid === group.createdBy);

  const handleInitiateRemoveMember = async (member) => {
    if (!isCreator) {
      toast.error('Only the group creator can remove members');
      return;
    }
    if (member.id === group.createdBy) {
      toast.error('The group creator cannot be removed from the group');
      return;
    }

    try {
      const [debtorSnap, creditorSnap] = await Promise.all([
        getDocs(query(
          collection(db, 'balances'),
          where('groupId', '==', groupId),
          where('debtorId', '==', member.id),
          where('isSettled', '==', false)
        )),
        getDocs(query(
          collection(db, 'balances'),
          where('groupId', '==', groupId),
          where('creditorId', '==', member.id),
          where('isSettled', '==', false)
        ))
      ]);

      const hasUnsettled = !debtorSnap.empty || !creditorSnap.empty;
      if (hasUnsettled) {
        toast.error('This member has unsettled balances. Please settle up first.');
        return;
      }

      setMemberToRemove(member);
    } catch (err) {
      console.error('Error checking member balances:', err);
      toast.error('Error checking member balances');
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!memberToRemove) return;
    setRemovingMember(true);
    try {
      await removeMemberFromGroup(groupId, memberToRemove.id);
      toast.success(`${memberToRemove.name} was removed from the group`);
      setMemberToRemove(null);
      await load();
    } catch (err) {
      console.error('Error removing member:', err);
      toast.error('Failed to remove member: ' + (err.message || 'Unknown error'));
    } finally {
      setRemovingMember(false);
    }
  };

  const handleAddMember = async (user) => {
    setAddingMember(true);
    try {
      await addMemberToGroup(groupId, user.id);
      toast.success(`${user.name} added to the group`);
      setShowAddMember(false);
      await load();
    } catch (err) {
      console.error('Error adding member:', err);
      toast.error('Failed to add member: ' + (err.message || 'Unknown error'));
    } finally {
      setAddingMember(false);
    }
  };


  const load = async () => {
    try {
      const [g, exps] = await Promise.all([getGroup(groupId), getGroupExpenses(groupId)]);
      if (!g) return navigate('/groups');
      setGroup(g);
      setExpenses(exps);

      const creatorIds = Array.from(new Set(exps.map(exp => exp.createdBy).filter(Boolean)));
      const creatorUsers = await getUsersByIds(creatorIds);
      const creatorMap = {};
      creatorUsers.forEach(user => { creatorMap[user.id] = user; });
      setCreators(creatorMap);

      const link = await getGroupInviteLink(groupId);
      if (link) {
        setInviteLink(link);
      } else {
        const createdLink = await createGroupInvite(groupId, g.name, currentUser?.uid || g.createdBy);
        setInviteLink(createdLink);
      }

      const mbrs = await getUsersByIds(g.memberIds);

      // Build ghost stubs for members whose ID was not found in Firestore (ghost: prefix IDs)
      const ghostStubs = g.memberIds
        .filter(id => String(id).startsWith('ghost:') || String(id).startsWith('ghost_'))
        .filter(id => !mbrs.find(m => m.id === id))
        .map(id => {
          const parts = String(id).split(':');
          let name = id;
          if (parts.length >= 3) {
            const type = parts[1];
            const value = parts.slice(2).join(':');
            name = type === 'email' ? value.split('@')[0] : value;
          }
          return { id, name, avatarColor: '#FF6B6B', isGhost: true };
        });

      const allMembers = [...mbrs, ...ghostStubs];
      setMembers(allMembers);
      const memberMap = {};
      allMembers.forEach(m => { memberMap[m.id] = m; });

      // Calculate group balances
      const [balQ1, settledBalQ] = await Promise.all([
        getDocs(query(collection(db, 'balances'), where('groupId', '==', groupId), where('isSettled', '==', false))),
        getDocs(query(collection(db, 'balances'), where('groupId', '==', groupId), where('isSettled', '==', true))),
      ]);
      const allBals = balQ1.docs.map(d => ({ id: d.id, ...d.data() }));
      const allSettledBals = settledBalQ.docs.map(d => ({ id: d.id, ...d.data() }));
      
      // Store all unsettled and settled balances
      setUnsettledBalances(allBals);
      setSettledBalances(allSettledBals);

      // Build group-level balance map
      const groupBalMap = {};
      allMembers.forEach(m => { groupBalMap[m.id] = {}; });
      allBals.forEach(({ debtorId, creditorId, amount }) => {
        if (!groupBalMap[debtorId]) groupBalMap[debtorId] = {};
        if (!groupBalMap[creditorId]) groupBalMap[creditorId] = {};
        groupBalMap[debtorId][creditorId] = (groupBalMap[debtorId][creditorId] || 0) - amount;
        groupBalMap[creditorId][debtorId] = (groupBalMap[creditorId][debtorId] || 0) + amount;
      });

      // Net balance per member (how much they owe/are owed overall)
      const netPerMember = {};
      allMembers.forEach(m => {
        let net = 0;
        allBals.forEach(b => {
          if (b.creditorId === m.id) net += b.amount;
          if (b.debtorId === m.id) net -= b.amount;
        });
        netPerMember[m.id] = net;
      });


      setBalances(netPerMember);
      setTransactions(simplifyDebts(netPerMember));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [groupId]);

  // After data loads, honour the hash or query params from navigation
  useEffect(() => {
    if (loading) return;
    const searchParams = new URLSearchParams(location.search);
    const tabParam = searchParams.get('tab');
    if (tabParam === 'summary') {
      setActiveTab('summary');
      return;
    }

    const hash = location.hash;
    if (!hash) return;

    if (hash.startsWith('#expense-')) {
      setActiveTab('expenses');
    } else if (hash.startsWith('#balance-')) {
      setActiveTab('balances');
    }

    setTimeout(() => {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.style.transition = 'box-shadow 0.3s ease';
        el.style.boxShadow = '0 0 0 3px var(--primary)';
        setTimeout(() => { el.style.boxShadow = ''; }, 2000);
      }
    }, 100);
  }, [loading, location.hash, location.search]);

  const handleSettle = async () => {
    if (!settleAmount || parseFloat(settleAmount) <= 0) return toast.error('Enter valid amount');
    setSettling(true);
    try {
      await recordSettlement({
        payerId: settleModal.from,
        receiverId: settleModal.to,
        amount: parseFloat(settleAmount),
        groupId,
      });
      toast.success('Settlement recorded!');
      setSettleModal(null);
      setSettleAmount('');
      load();
    } catch {
      toast.error('Failed to record settlement');
    } finally {
      setSettling(false);
    }
  };

  const calculatePeriodTotal = (period) => {
    if (period === 'all') {
      return expenses.reduce((sum, exp) => sum + exp.amount, 0);
    }
    const today = new Date();
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    
    let startDate;
    
    if (period === 'weekly') {
      // Get Monday of current week
      const dayOfWeek = now.getDay();
      const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
      startDate = new Date(now.setDate(diff));
    } else {
      // Get first day of current month
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }
    
    return expenses
      .filter(exp => {
        const expDate = new Date(exp.date);
        expDate.setHours(0, 0, 0, 0);
        return expDate >= startDate && expDate <= today;
      })
      .reduce((sum, exp) => sum + exp.amount, 0);
  };

  const getPeriodExpenseLinks = () => {
    if (timePeriod === 'all') {
      return expenses.map(exp => ({ expenseId: exp.id, description: exp.description }));
    }
    const now = new Date();
    const periodStart = new Date(now);
    if (timePeriod === 'weekly') {
      periodStart.setDate(now.getDate() - 7);
    } else {
      periodStart.setMonth(now.getMonth() - 1);
    }
    return expenses
      .filter(exp => new Date(exp.date) >= periodStart)
      .map(exp => ({ expenseId: exp.id, description: exp.description }));
  };

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
      <Spinner size={32} color="var(--primary)" />
    </div>
  );

  const memberMap = {};
  members.forEach(m => { memberMap[m.id] = m; });

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader title={group?.name || 'Group'} onBack={() => navigate('/groups')}
        right={<Button size="sm" onClick={() => navigate(`/expenses/new?groupId=${groupId}`)}>+ Expense</Button>} />

      <div style={{ padding: '0 16px 12px' }}>
        <Button size="sm" variant="primary" onClick={() => setInviteOpen(prev => !prev)}>
          Group invite link
        </Button>
        {inviteOpen && (
          <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--bg-card2)', border: '1px solid var(--border)', overflowWrap: 'break-word' }}>
              {inviteLink || 'Generating invite link...'}
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Button size="sm" variant="primary" onClick={async () => {
                if (!inviteLink) return;
                try {
                  await navigator.clipboard.writeText(inviteLink);
                  setCopySuccess(true);
                  setTimeout(() => setCopySuccess(false), 2000);
                } catch (err) {
                  toast.error('Unable to copy invite link');
                }
              }}>
                {copySuccess ? 'Copied! ✓' : 'Copy'}
              </Button>
              <Button size="sm" variant="primary" onClick={() => {
                const message = encodeURIComponent(`Join our group: ${inviteLink}`);
                window.open(`https://api.whatsapp.com/send?text=${message}`, '_blank');
              }}>
                Share WhatsApp
              </Button>
              <Button size="sm" variant="primary" onClick={() => {
                window.location.href = `mailto:?subject=${encodeURIComponent('Group Invite')}&body=${encodeURIComponent(`Join our group: ${inviteLink}`)}`;
              }}>
                Share Email
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Group summary */}
      <div style={{ padding: '16px' }}>
        <Card style={{
          background: 'linear-gradient(135deg, #EEF8F0 0%, #F9FCF7 100%)',
          border: '1px solid var(--border)', marginBottom: '16px', padding: '20px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '12px' }}>
            <div>
              <p style={{ color: 'var(--text-muted)', fontSize: '12px', margin: 0 }}>
                {timePeriod === 'weekly' ? 'Weekly spending' : timePeriod === 'monthly' ? 'Monthly spending' : 'All spending'}
              </p>
              <p style={{ fontSize: '28px', fontWeight: 800, color: 'var(--primary)', margin: '8px 0 0 0' }}>
                {formatCurrency(calculatePeriodTotal(timePeriod))}
              </p>
              <ExpenseLinks
                expenseLinks={getPeriodExpenseLinks()}
                totalAmount={calculatePeriodTotal(timePeriod)}
                color="var(--primary)"
                showTotal={getPeriodExpenseLinks().length > 1}
                hideLinks={timePeriod === 'all'}
              />

            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button onClick={() => setTimePeriod('weekly')} style={{
                padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 600,
                border: timePeriod === 'weekly' ? '1px solid var(--primary)' : '1px solid var(--border)',
                background: timePeriod === 'weekly' ? 'var(--primary)' : 'transparent',
                color: timePeriod === 'weekly' ? 'white' : 'var(--text)',
                cursor: 'pointer', transition: 'all 0.2s'
              }}>Weekly</button>
              <button onClick={() => setTimePeriod('monthly')} style={{
                padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 600,
                border: timePeriod === 'monthly' ? '1px solid var(--primary)' : '1px solid var(--border)',
                background: timePeriod === 'monthly' ? 'var(--primary)' : 'transparent',
                color: timePeriod === 'monthly' ? 'white' : 'var(--text)',
                cursor: 'pointer', transition: 'all 0.2s'
              }}>Monthly</button>
              <button onClick={() => setTimePeriod('all')} style={{
                padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 600,
                border: timePeriod === 'all' ? '1px solid var(--primary)' : '1px solid var(--border)',
                background: timePeriod === 'all' ? 'var(--primary)' : 'transparent',
                color: timePeriod === 'all' ? 'white' : 'var(--text)',
                cursor: 'pointer', transition: 'all 0.2s'
              }}>All</button>
            </div>

          </div>
          <div
            onClick={() => setActiveTab('members')}
            title="View group members"
            style={{ display: 'flex', gap: '-8px', cursor: 'pointer' }}
          >
            {members.slice(0, 6).map((m, i) => (
              <div key={m.id} style={{ marginLeft: i > 0 ? '-8px' : 0, zIndex: members.length - i }}>
                <Avatar name={m.name} color={m.avatarColor} size={32}
                  style={{ border: '2px solid var(--bg-card)' }} />
              </div>
            ))}
            {members.length > 6 && (
              <div style={{
                marginLeft: '-8px', width: 32, height: 32, borderRadius: '50%',
                background: 'var(--bg-card2)', display: 'flex', alignItems: 'center',
                justifyContent: 'center', fontSize: '11px', fontWeight: 700,
                border: '2px solid var(--bg-card)',
              }}>+{members.length - 6}</div>
            )}
          </div>
        </Card>

        {/* Tabs */}
        <div style={{
          display: 'flex', background: 'var(--bg-card2)', borderRadius: '12px',
          padding: '4px', marginBottom: '16px',
        }}>
          {['expenses', 'balances', 'settle', 'summary', 'members'].map(t => (
            <button key={t} onClick={() => setActiveTab(t)}
              style={{
                flex: 1, padding: '10px', borderRadius: '10px', fontWeight: 600,
                fontSize: '13px', cursor: 'pointer', transition: 'all 0.2s', textTransform: 'capitalize',
                background: activeTab === t ? 'var(--bg-card)' : 'transparent',
                color: activeTab === t ? 'var(--text)' : 'var(--text-muted)',
                border: activeTab === t ? '1px solid var(--border)' : 'none',
              }}>
              {t === 'members' ? `Members (${members.length})` : t}
            </button>
          ))}
        </div>

        {/* Summary tab */}
        {activeTab === 'summary' && (() => {
          const totalSpent = calculatePeriodTotal(timePeriod);
          const activeMemberCount = members.length || 1;
          const avgPerPerson = totalSpent / activeMemberCount;

          // Date bounds for current period
          const now = new Date();
          now.setHours(0, 0, 0, 0);
          let startDate = new Date(0);
          let endDate = new Date();
          if (timePeriod === 'weekly') {
            const dayOfWeek = now.getDay();
            const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
            startDate = new Date(now.setDate(diff));
            endDate = new Date(startDate);
            endDate.setDate(startDate.getDate() + 6);
            endDate.setHours(23, 59, 59, 999);
          } else if (timePeriod === 'monthly') {
            startDate = new Date(now.getFullYear(), now.getMonth(), 1);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
          }

          const filteredExpenses = timePeriod === 'all'
            ? expenses
            : expenses.filter(exp => {
                const expDate = new Date(exp.date);
                return expDate >= startDate && expDate <= endDate;
              });

          // 1. My total paid for group
          const myTotalPaidForGroup = filteredExpenses
            .filter(exp => exp.paidBy === currentUser.uid)
            .reduce((sum, exp) => sum + (exp.amount || 0), 0);

          // 2. Settled to me
          const settledToMe = settledBalances
            .filter(bal => bal.creditorId === currentUser.uid)
            .reduce((sum, bal) => sum + (bal.amount || 0), 0);

          // 3. Member spending calculation for "Who Paid Most"
          const whoPaidMap = {};
          members.forEach(m => { whoPaidMap[m.id] = 0; });
          filteredExpenses.forEach(exp => {
            if (whoPaidMap[exp.paidBy] !== undefined) {
              whoPaidMap[exp.paidBy] += (exp.amount || 0);
            }
          });
          const whoPaidList = members
            .map(m => ({
              id: m.id,
              name: m.name,
              avatarColor: m.avatarColor,
              amount: whoPaidMap[m.id] || 0,
              isCurrentUser: m.id === currentUser?.uid,
            }))
            .sort((a, b) => b.amount - a.amount);
          const maxPaid = Math.max(...whoPaidList.map(w => w.amount), 1);

          // 4. Category breakdown calculation
          const catTotals = {};
          filteredExpenses.forEach(exp => {
            const cat = exp.category || 'other';
            catTotals[cat] = (catTotals[cat] || 0) + (exp.amount || 0);
          });
          const categoryList = Object.keys(catTotals)
            .map(catKey => {
              const catInfo = EXPENSE_CATEGORIES.find(c => c.value === catKey) || { label: catKey, emoji: '📦', color: '#6B7280' };
              const amount = catTotals[catKey];
              const percentage = totalSpent > 0 ? (amount / totalSpent) * 100 : 0;
              return {
                key: catKey,
                label: catInfo.label,
                emoji: catInfo.emoji,
                color: catInfo.color || '#6B7280',
                amount,
                percentage,
              };
            })
            .filter(c => c.amount > 0)
            .sort((a, b) => b.amount - a.amount);

          // Build SVG Donut slices
          let accumulatedPercentage = 0;
          const donutSlices = categoryList.map(item => {
            const strokeDasharray = `${item.percentage} ${100 - item.percentage}`;
            const strokeDashoffset = -accumulatedPercentage;
            accumulatedPercentage += item.percentage;
            return {
              ...item,
              strokeDasharray,
              strokeDashoffset,
            };
          });

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* 1. Total Spent Overview Card */}
              <Card style={{
                background: 'linear-gradient(135deg, #EEF8F0 0%, #F9FCF7 100%)',
                border: '1px solid var(--border)',
                padding: '20px',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '13px', fontWeight: 600 }}>
                      <TrendingUp size={16} color="var(--primary)" />
                      {timePeriod === 'weekly' ? 'This Week (Mon – Sun)' : timePeriod === 'monthly' ? 'This Month (1 – End)' : 'All Time Spending'}
                    </div>
                    <p style={{ fontSize: '30px', fontWeight: 800, color: 'var(--primary)', margin: '8px 0 0 0' }}>
                      {formatCurrency(totalSpent)}
                    </p>
                  </div>

                  {/* Period Filter Buttons */}
                  <div style={{ display: 'flex', gap: '6px', background: 'var(--surface2)', padding: '3px', borderRadius: '8px' }}>
                    {['weekly', 'monthly', 'all'].map(p => (
                      <button
                        key={p}
                        onClick={() => setTimePeriod(p)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: 700,
                          border: 'none',
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                          background: timePeriod === p ? 'var(--primary)' : 'transparent',
                          color: timePeriod === p ? '#FFFFFF' : 'var(--text-muted)',
                        }}
                      >
                        {p === 'weekly' ? 'Week' : p === 'monthly' ? 'Month' : 'All'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sub Stats Row */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                  gap: '12px',
                  paddingTop: '14px',
                  borderTop: '1px solid rgba(0,0,0,0.06)',
                }}>
                  <div style={{ background: 'var(--surface)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>Avg / Person</span>
                    <p style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text)', margin: '4px 0 0 0' }}>
                      {formatCurrency(avgPerPerson)}
                    </p>
                  </div>

                  <div style={{ background: 'var(--surface)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>You Paid for Group</span>
                    <p style={{ fontSize: '16px', fontWeight: 800, color: 'var(--primary)', margin: '4px 0 0 0' }}>
                      {formatCurrency(myTotalPaidForGroup)}
                    </p>
                  </div>

                  <div style={{ background: 'var(--surface)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>Settled to You</span>
                    <p style={{ fontSize: '16px', fontWeight: 800, color: '#16A34A', margin: '4px 0 0 0' }}>
                      {formatCurrency(settledToMe)}
                    </p>
                  </div>
                </div>
              </Card>

              {/* 2. "Who Paid Most" Bar Chart Card */}
              <Card style={{ padding: '18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                  <BarChart3 size={18} color="var(--primary)" />
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text)' }}>
                    Who Paid Most
                  </h3>
                </div>

                {whoPaidList.length === 0 || whoPaidList.every(w => w.amount === 0) ? (
                  <p style={{ fontSize: '13px', color: 'var(--text-muted)', textAlign: 'center', padding: '16px 0' }}>
                    No payments in this period.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {whoPaidList.map((member, idx) => {
                      const percentage = Math.round((member.amount / maxPaid) * 100);
                      const isTopPayer = idx === 0 && member.amount > 0;
                      return (
                        <div key={member.id} style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <Avatar name={member.name} color={member.avatarColor} size={24} />
                              <span style={{ fontWeight: isTopPayer ? 800 : 600, color: isTopPayer ? 'var(--primary)' : 'var(--text)' }}>
                                {member.name} {member.isCurrentUser ? '(You)' : ''} {isTopPayer && '👑'}
                              </span>
                            </div>
                            <span style={{ fontWeight: 700, color: 'var(--text)' }}>
                              {formatCurrency(member.amount)}
                            </span>
                          </div>
                          {/* Bar track */}
                          <div style={{
                            width: '100%',
                            height: '10px',
                            background: 'var(--surface2)',
                            borderRadius: '999px',
                            overflow: 'hidden',
                          }}>
                            <div style={{
                              width: `${percentage}%`,
                              height: '100%',
                              background: isTopPayer
                                ? 'linear-gradient(90deg, var(--primary) 0%, #10B981 100%)'
                                : 'var(--primary-light)',
                              borderRadius: '999px',
                              transition: 'width 0.4s ease',
                            }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* 3. Category Breakdown Donut Chart Card */}
              <Card style={{ padding: '18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                  <PieChart size={18} color="var(--primary)" />
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text)' }}>
                    Category Breakdown
                  </h3>
                </div>

                {categoryList.length === 0 ? (
                  <p style={{ fontSize: '13px', color: 'var(--text-muted)', textAlign: 'center', padding: '16px 0' }}>
                    No expenses recorded in this period.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
                    {/* SVG Donut Chart */}
                    <div style={{ position: 'relative', width: '160px', height: '160px' }}>
                      <svg width="160" height="160" viewBox="0 0 40 40" style={{ transform: 'rotate(-90deg)' }}>
                        <circle
                          cx="20"
                          cy="20"
                          r="15.91549430918954"
                          fill="transparent"
                          stroke="var(--surface2)"
                          strokeWidth="5"
                        />
                        {donutSlices.map(slice => (
                          <circle
                            key={slice.key}
                            cx="20"
                            cy="20"
                            r="15.91549430918954"
                            fill="transparent"
                            stroke={slice.color}
                            strokeWidth="5"
                            strokeDasharray={slice.strokeDasharray}
                            strokeDashoffset={slice.strokeDashoffset}
                            style={{ transition: 'stroke-dasharray 0.5s ease' }}
                          />
                        ))}
                      </svg>
                      {/* Center Total in Donut */}
                      <div style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                        textAlign: 'center',
                        padding: '8px',
                      }}>
                        <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>Total</span>
                        <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text)', lineHeight: 1.2 }}>
                          {formatCurrency(totalSpent)}
                        </span>
                      </div>
                    </div>

                    {/* Category Legend list */}
                    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {categoryList.map(item => (
                        <div
                          key={item.key}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            background: 'var(--surface2)',
                            borderRadius: '8px',
                            fontSize: '13px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{
                              width: '10px',
                              height: '10px',
                              borderRadius: '50%',
                              background: item.color,
                              flexShrink: 0,
                            }} />
                            <span style={{ fontSize: '15px' }}>{item.emoji}</span>
                            <span style={{ fontWeight: 600, color: 'var(--text)' }}>{item.label}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>
                              {item.percentage.toFixed(1)}%
                            </span>
                            <span style={{ fontWeight: 700, color: 'var(--text)' }}>
                              {formatCurrency(item.amount)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>

              {/* 4. Spending Over Time Line Chart Card */}
              <Card style={{ padding: '18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                  <LineChart size={18} color="var(--primary)" />
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text)' }}>
                    Spending Over Time
                  </h3>
                </div>

                {(() => {
                  if (filteredExpenses.length === 0) {
                    return (
                      <p style={{ fontSize: '13px', color: 'var(--text-muted)', textAlign: 'center', padding: '16px 0' }}>
                        No expenses recorded in this period.
                      </p>
                    );
                  }

                  // Build time-series intervals
                  const points = [];
                  if (timePeriod === 'weekly') {
                    // Monday to Sunday (7 days)
                    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
                    for (let i = 0; i < 7; i++) {
                      const cur = new Date(startDate);
                      cur.setDate(startDate.getDate() + i);
                      const curStr = cur.toISOString().split('T')[0];
                      const dayTotal = filteredExpenses.filter(exp => {
                        const expStr = new Date(exp.date).toISOString().split('T')[0];
                        return expStr === curStr;
                      }).reduce((sum, exp) => sum + (exp.amount || 0), 0);
                      points.push({ label: dayLabels[i], amount: dayTotal, dateStr: curStr });
                    }
                  } else if (timePeriod === 'monthly') {
                    // Split month into 4 weeks/intervals
                    const lastDay = endDate.getDate();
                    const intervals = [
                      { label: 'Day 1-7', start: 1, end: 7 },
                      { label: 'Day 8-14', start: 8, end: 14 },
                      { label: 'Day 15-21', start: 15, end: 21 },
                      { label: `Day 22-${lastDay}`, start: 22, end: lastDay },
                    ];
                    intervals.forEach(inv => {
                      const invTotal = filteredExpenses.filter(exp => {
                        const expDateNum = new Date(exp.date).getDate();
                        return expDateNum >= inv.start && expDateNum <= inv.end;
                      }).reduce((sum, exp) => sum + (exp.amount || 0), 0);
                      points.push({ label: inv.label, amount: invTotal });
                    });
                  } else {
                    // Group by month over all expenses
                    const monthMap = {};
                    const sortedExps = [...filteredExpenses].sort((a, b) => new Date(a.date) - new Date(b.date));
                    sortedExps.forEach(exp => {
                      const mKey = format(new Date(exp.date), 'MMM yyyy');
                      monthMap[mKey] = (monthMap[mKey] || 0) + (exp.amount || 0);
                    });
                    const keys = Object.keys(monthMap);
                    if (keys.length <= 1) {
                      // fallback to individual expense dates if only 1 month
                      sortedExps.forEach(exp => {
                        points.push({ label: format(new Date(exp.date), 'MMM d'), amount: exp.amount });
                      });
                    } else {
                      keys.forEach(k => {
                        points.push({ label: k, amount: monthMap[k] });
                      });
                    }
                  }

                  const maxAmount = Math.max(...points.map(p => p.amount), 1);
                  const svgWidth = 320;
                  const svgHeight = 150;
                  const padLeft = 30;
                  const padRight = 20;
                  const padTop = 20;
                  const padBottom = 30;
                  const plotWidth = svgWidth - padLeft - padRight;
                  const plotHeight = svgHeight - padTop - padBottom;

                  const coords = points.map((p, i) => {
                    const x = padLeft + (points.length > 1 ? (i / (points.length - 1)) * plotWidth : plotWidth / 2);
                    const y = padTop + plotHeight - (p.amount / maxAmount) * plotHeight;
                    return { ...p, x, y };
                  });

                  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
                  const areaPath = coords.length > 0
                    ? `${linePath} L ${coords[coords.length - 1].x} ${padTop + plotHeight} L ${coords[0].x} ${padTop + plotHeight} Z`
                    : '';

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div style={{ width: '100%', overflowX: 'auto' }}>
                        <svg
                          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                          style={{ width: '100%', height: 'auto', minWidth: '280px', display: 'block' }}
                        >
                          <defs>
                            <linearGradient id="spendingGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.3" />
                              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>

                          {/* Grid Lines */}
                          {[0, 0.5, 1].map((pct, idx) => {
                            const y = padTop + plotHeight * (1 - pct);
                            return (
                              <line
                                key={idx}
                                x1={padLeft}
                                y1={y}
                                x2={padLeft + plotWidth}
                                y2={y}
                                stroke="var(--border)"
                                strokeDasharray="3 3"
                                strokeWidth="1"
                              />
                            );
                          })}

                          {/* Area Fill */}
                          {areaPath && (
                            <path d={areaPath} fill="url(#spendingGrad)" />
                          )}

                          {/* Line */}
                          {linePath && (
                            <path
                              d={linePath}
                              fill="none"
                              stroke="var(--primary)"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}

                          {/* Data points & Labels */}
                          {coords.map((c, i) => (
                            <g key={i}>
                              <circle
                                cx={c.x}
                                cy={c.y}
                                r="4.5"
                                fill="#FFFFFF"
                                stroke="var(--primary)"
                                strokeWidth="2.5"
                              />
                              <text
                                x={c.x}
                                y={padTop + plotHeight + 18}
                                textAnchor="middle"
                                fontSize="10"
                                fill="var(--text-muted)"
                                fontWeight="600"
                              >
                                {c.label}
                              </text>
                            </g>
                          ))}
                        </svg>
                      </div>

                      {/* Values summary row */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
                        {points.map((p, i) => (
                          <div
                            key={i}
                            style={{
                              flex: '1 1 70px',
                              background: 'var(--surface2)',
                              padding: '6px 10px',
                              borderRadius: '6px',
                              textAlign: 'center',
                            }}
                          >
                            <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', fontWeight: 600 }}>
                              {p.label}
                            </span>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: p.amount > 0 ? 'var(--text)' : 'var(--text-muted)' }}>
                              {formatCurrency(p.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </Card>

              {/* 5. Settlement Speed Chart Card (Gamified) */}
              <Card style={{ padding: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Zap size={18} color="#EA580C" />
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text)' }}>
                      Settlement Speed & Streaks
                    </h3>
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>
                    ⚡ Ranked by speed
                  </span>
                </div>

                {(() => {
                  if (settledBalances.length === 0) {
                    return (
                      <div style={{ textAlign: 'center', padding: '16px 8px' }}>
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 8px 0' }}>
                          No settled transactions yet.
                        </p>
                        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>
                          When members settle debts, their settlement speed & streaks will be tracked here!
                        </p>
                      </div>
                    );
                  }

                  // Compute settlement speed stats per debtor
                  const memberSpeedMap = {};
                  members.forEach(m => {
                    memberSpeedMap[m.id] = {
                      sameDay: 0,
                      within3Days: 0,
                      within7Days: 0,
                      over7Days: 0,
                      totalSettled: 0,
                      totalDays: 0,
                    };
                  });

                  settledBalances.forEach(bal => {
                    if (!bal.debtorId || !memberSpeedMap[bal.debtorId]) return;
                    
                    const settledTime = bal.settledAt?.toDate
                      ? bal.settledAt.toDate().getTime()
                      : bal.settledAt?.seconds
                        ? bal.settledAt.seconds * 1000
                        : new Date(bal.settledAt || Date.now()).getTime();

                    const createdTime = bal.createdAt?.toDate
                      ? bal.createdAt.toDate().getTime()
                      : bal.createdAt?.seconds
                        ? bal.createdAt.seconds * 1000
                        : new Date(bal.createdAt || Date.now()).getTime();

                    const diffDays = Math.max(0, (settledTime - createdTime) / (1000 * 60 * 60 * 24));
                    const stats = memberSpeedMap[bal.debtorId];
                    stats.totalSettled += 1;
                    stats.totalDays += diffDays;

                    if (diffDays <= 1) {
                      stats.sameDay += 1;
                    } else if (diffDays <= 3) {
                      stats.within3Days += 1;
                    } else if (diffDays <= 7) {
                      stats.within7Days += 1;
                    } else {
                      stats.over7Days += 1;
                    }
                  });

                  // Calculate score and badge for each member
                  const rankedMembers = members
                    .map(m => {
                      const stats = memberSpeedMap[m.id];
                      const avgDays = stats.totalSettled > 0 ? (stats.totalDays / stats.totalSettled) : 999;
                      
                      // Speed score 0 - 100 (weighted: sameDay=100pts, 3days=70pts, 7days=40pts, >7days=10pts)
                      let score = 0;
                      if (stats.totalSettled > 0) {
                        const pts = (stats.sameDay * 100) + (stats.within3Days * 70) + (stats.within7Days * 40) + (stats.over7Days * 10);
                        score = Math.round(pts / stats.totalSettled);
                      }

                      // Badge classification
                      let badge = null;
                      if (stats.totalSettled >= 1) {
                        if (avgDays <= 1.5 || score >= 85) {
                          badge = { label: '⚡ Lightning Fast', bg: '#FEF3C7', color: '#D97706', emoji: '⚡' };
                        } else if (avgDays <= 3.5 || score >= 65) {
                          badge = { label: '🚀 Swift Settler', bg: '#E0E7FF', color: '#4338CA', emoji: '🚀' };
                        } else if (avgDays <= 7 || score >= 40) {
                          badge = { label: '👍 Steady Payer', bg: '#DCFCE7', color: '#15803D', emoji: '👍' };
                        } else {
                          badge = { label: '🐢 Taking Time', bg: '#FEE2E2', color: '#B91C1C', emoji: '🐢' };
                        }
                      }

                      return {
                        id: m.id,
                        name: m.name,
                        avatarColor: m.avatarColor,
                        isCurrentUser: m.id === currentUser?.uid,
                        ...stats,
                        avgDays: stats.totalSettled > 0 ? avgDays.toFixed(1) : null,
                        score,
                        badge,
                      };
                    })
                    .filter(m => m.totalSettled > 0)
                    .sort((a, b) => b.score - a.score || a.avgDays - b.avgDays);

                  if (rankedMembers.length === 0) {
                    return (
                      <p style={{ fontSize: '13px', color: 'var(--text-muted)', textAlign: 'center', padding: '16px 0' }}>
                        No member settlement data found.
                      </p>
                    );
                  }

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      {/* Legend */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981' }} />
                          Same day (≤ 24h)
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#3B82F6' }} />
                          ≤ 3 days
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#F59E0B' }} />
                          4–7 days
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#EF4444' }} />
                          &gt; 7 days
                        </div>
                      </div>

                      {/* Member Speed List */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        {rankedMembers.map((m, idx) => {
                          const sameDayPct = (m.sameDay / m.totalSettled) * 100;
                          const within3Pct = (m.within3Days / m.totalSettled) * 100;
                          const within7Pct = (m.within7Days / m.totalSettled) * 100;
                          const over7Pct = (m.over7Days / m.totalSettled) * 100;

                          return (
                            <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              {/* Header row: Member, Badge, Avg Days */}
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span style={{
                                    fontSize: '12px',
                                    fontWeight: 800,
                                    width: '18px',
                                    color: idx === 0 ? '#F59E0B' : 'var(--text-muted)',
                                  }}>
                                    #{idx + 1}
                                  </span>
                                  <Avatar name={m.name} color={m.avatarColor} size={24} />
                                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)' }}>
                                    {m.name} {m.isCurrentUser ? '(You)' : ''}
                                  </span>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  {m.badge && (
                                    <span style={{
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      padding: '2px 8px',
                                      borderRadius: '999px',
                                      background: m.badge.bg,
                                      color: m.badge.color,
                                    }}>
                                      {m.badge.label}
                                    </span>
                                  )}
                                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                                    avg ~{m.avgDays}d ({m.totalSettled})
                                  </span>
                                </div>
                              </div>

                              {/* Multi-segment Horizontal Bar */}
                              <div style={{
                                width: '100%',
                                height: '10px',
                                background: 'var(--surface2)',
                                borderRadius: '999px',
                                overflow: 'hidden',
                                display: 'flex',
                              }}>
                                {sameDayPct > 0 && (
                                  <div
                                    title={`Same day: ${m.sameDay}`}
                                    style={{ width: `${sameDayPct}%`, height: '100%', background: '#10B981' }}
                                  />
                                )}
                                {within3Pct > 0 && (
                                  <div
                                    title={`Within 3 days: ${m.within3Days}`}
                                    style={{ width: `${within3Pct}%`, height: '100%', background: '#3B82F6' }}
                                  />
                                )}
                                {within7Pct > 0 && (
                                  <div
                                    title={`Within 7 days: ${m.within7Days}`}
                                    style={{ width: `${within7Pct}%`, height: '100%', background: '#F59E0B' }}
                                  />
                                )}
                                {over7Pct > 0 && (
                                  <div
                                    title={`Over 7 days: ${m.over7Days}`}
                                    style={{ width: `${over7Pct}%`, height: '100%', background: '#EF4444' }}
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </Card>
            </div>
          );
        })()}

        {/* Expenses tab */}
        {activeTab === 'expenses' && (
          expenses.length === 0 ? (
            <EmptyState emoji="🧾" title="No expenses yet"
              action={<Button onClick={() => navigate(`/expenses/new?groupId=${groupId}`)}>Add Expense</Button>} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {expenses.map(exp => {
                const cat = EXPENSE_CATEGORIES.find(c => c.value === exp.category);
                const payer = memberMap[exp.paidBy];
                const myShare = exp.splits?.[currentUser.uid] || 0;
                const iPaid = exp.paidBy === currentUser.uid;
                // Check if this expense has unsettled balances
                const expenseUnsettled = unsettledBalances.filter(b => b.expenseId === exp.id);
                const hasUnsettledDebt = expenseUnsettled.length > 0;
                return (
                  <Card key={exp.id} onClick={() => navigate(`/expenses/${exp.id}`)} style={{ 
                    padding: '14px',
                    borderLeft: hasUnsettledDebt ? '4px solid var(--danger)' : '4px solid transparent',
                    background: hasUnsettledDebt ? 'rgba(255, 68, 68, 0.02)' : 'transparent'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: 42, height: 42, borderRadius: '12px',
                        background: 'var(--bg-card2)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px',
                      }}>{cat?.emoji || '📦'}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <p style={{ fontWeight: 600, margin: 0 }}>{exp.description}</p>
                          {hasUnsettledDebt && <Badge color="var(--danger)">Unsettled</Badge>}
                        </div>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px', margin: 0 }}>
                          Added by {creators[exp.createdBy]?.name || 'Unknown'}
                        </p>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                          {payer?.name || 'Someone'} paid · {format(new Date(exp.date), 'MMM d')}
                        </p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontWeight: 700, margin: 0, ...(exp.isSettled === true ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : {}) }}>{formatCurrency(exp.amount)}</p>
                        <p style={{ fontSize: '12px', margin: '4px 0 0 0', ...(exp.isSettled === true ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : { color: iPaid ? 'var(--primary)' : 'var(--danger)' }) }}>
                          {iPaid ? `+${formatCurrency(exp.amount - myShare)}` : `-${formatCurrency(myShare)}`}
                        </p>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )
        )}

        {/* Balances tab */}
        {activeTab === 'balances' && (() => {
          // Build expenseMap for quick lookup
          const expenseMap = {};
          expenses.forEach(exp => { expenseMap[exp.id] = exp; });
          return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {members.map(m => {
              const bal = balances[m.id] || 0;
              const isGhost = m.isGhost || String(m.id).startsWith('ghost:') || String(m.id).startsWith('ghost_');
              const isMemberCreator = m.id === group?.createdBy;
              const isSettled = Math.abs(bal) < 0.01;
              const InviteBtn = isGhost ? (
                <button
                  type="button"
                  onClick={() => {
                    const txt = `Join our SharePay group! Register here: ${window.location.origin}/register`;
                    navigator.clipboard.writeText(txt);
                    window.alert('Invite link copied!');
                  }}
                  style={{
                    border: 'none', background: 'var(--primary)', color: 'white',
                    borderRadius: '10px', padding: '3px 10px', fontSize: '11px',
                    cursor: 'pointer', fontWeight: 700, marginLeft: '6px', flexShrink: 0,
                  }}
                >
                  Invite
                </button>
              ) : null;

              // Get unique expense links for this member from unsettledBalances
              const memberExpenseLinks = [];
              const seenExpIds = new Set();
              unsettledBalances.forEach(b => {
                if ((b.debtorId === m.id || b.creditorId === m.id) && b.expenseId && !seenExpIds.has(b.expenseId)) {
                  const exp = expenseMap[b.expenseId];
                  if (exp) {
                    memberExpenseLinks.push({ expenseId: b.expenseId, description: exp.description });
                    seenExpIds.add(b.expenseId);
                  }
                }
              });

              if (isSettled) return (
                <Card key={m.id} style={{ padding: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Avatar name={m.name} color={m.avatarColor} size={40} />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                        <p style={{ fontWeight: 600, margin: 0 }}>{m.name}</p>
                        {isMemberCreator && (
                          <Badge color="var(--primary)" bg="rgba(0, 196, 140, 0.15)">👑 Creator</Badge>
                        )}
                        {InviteBtn}
                      </div>
                      {isGhost && <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>Not yet registered</p>}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Badge color="#8892B0">Settled up</Badge>
                      {isCreator && !isMemberCreator && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleInitiateRemoveMember(m)}
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                        >
                          <Trash2 size={13} /> Remove
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
              const owesGroup = bal < 0;
              return (
                <Card key={m.id} style={{ padding: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Avatar name={m.name} color={m.avatarColor} size={40} />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                        <p style={{ fontWeight: 600, margin: 0 }}>{m.name}</p>
                        {isMemberCreator && (
                          <Badge color="var(--primary)" bg="rgba(0, 196, 140, 0.15)">👑 Creator</Badge>
                        )}
                        {InviteBtn}
                      </div>
                      <p style={{ fontSize: '12px', color: owesGroup ? 'var(--danger)' : 'var(--primary)', margin: '2px 0 0 0' }}>
                        {isGhost ? (owesGroup ? 'owes group (pending sign-up)' : 'is owed (pending sign-up)') : (owesGroup ? 'owes group' : 'Paid for group')}
                      </p>
                      {memberExpenseLinks.length > 0 && (
                        <div style={{ marginTop: '5px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          {memberExpenseLinks.map(({ expenseId, description }) => (
                            <SingleExpenseLink
                              key={expenseId}
                              expenseId={expenseId}
                              description={description}
                              color={owesGroup ? 'var(--danger)' : 'var(--primary)'}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                   
                  </div>
                </Card>
              );
            })}
          </div>
          );
        })()}

        {/* Settle tab */}
        {activeTab === 'settle' && (() => {
          const expenseMap = {};
          expenses.forEach(exp => { expenseMap[exp.id] = exp; });
          return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>
              All outstanding transactions (until settled):
            </p>
            {unsettledBalances.length === 0 ? (
              <EmptyState emoji="🎉" title="All settled up!" subtitle="No outstanding balances in this group" />
            ) : (
              [...unsettledBalances].sort((a, b) => {
                const aIsDebtor = currentUser.uid === a.debtorId;
                const aIsCreditor = currentUser.uid === a.creditorId;
                const bIsDebtor = currentUser.uid === b.debtorId;
                const bIsCreditor = currentUser.uid === b.creditorId;

                const getPriority = (isDebtor, isCreditor) => {
                  if (isDebtor) return 1;
                  if (isCreditor) return 2;
                  return 3;
                };

                return getPriority(aIsDebtor, aIsCreditor) - getPriority(bIsDebtor, bIsCreditor);
              }).map((bal) => {
                const fromUser = memberMap[bal.debtorId];

                const toUser = memberMap[bal.creditorId];
                const isDebitor = currentUser.uid === bal.debtorId;
                const linkedExpense = bal.expenseId ? expenseMap[bal.expenseId] : null;
                return (
                  <Card key={bal.id} style={{ padding: '14px', borderLeft: '4px solid var(--danger)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Avatar name={fromUser?.name} color={fromUser?.avatarColor} size={36} />
                      <div style={{ flex: 1 }}>
                        <p style={{ fontSize: '14px', fontWeight: 600, margin: 0 }}>
                          {fromUser?.name} → {toUser?.name}
                        </p>
                        {bal.expenseId && (
                          <SingleExpenseLink
                            expenseId={bal.expenseId}
                            description={linkedExpense?.description}
                            color="var(--primary)"
                          />
                        )}

                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                          {formatCurrency(bal.amount)}
                        </p>
                      </div>
                      {isDebitor && (
                        <Button size="sm" onClick={() => { 
                          setSettleModal({ 
                            from: bal.debtorId, 
                            to: bal.creditorId, 
                            amount: bal.amount,
                            balanceId: bal.id 
                          }); 
                          setSettleAmount(bal.amount.toString()); 
                        }}>
                          Settle Up
                        </Button>
                       )}
                    </div>
                  </Card>
                );
              })
            )}
          </div>
          );
        })()}

        {/* Members tab */}
        {activeTab === 'members' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Header / Admin Info */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '4px 2px',
            }}>
              <div>
                <p style={{ fontWeight: 700, fontSize: '15px', margin: 0 }}>
                  Group Members ({members.length})
                </p>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                  {isCreator ? '👑 You are the group creator' : `Created by ${members.find(m => m.id === group?.createdBy)?.name || 'Admin'}`}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button size="sm" onClick={() => setShowAddMember(true)}>
                  <UserPlus size={15} /> Add Member
                </Button>
              </div>
            </div>

            {/* Member Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {members.map(m => {
                const bal = balances[m.id] || 0;
                const isGhost = m.isGhost || String(m.id).startsWith('ghost:') || String(m.id).startsWith('ghost_');
                const isMemberCreator = m.id === group?.createdBy;
                const isCurrentUser = m.id === currentUser?.uid;
                const isSettled = Math.abs(bal) < 0.01;
                const owesGroup = bal < 0;

                return (
                  <Card key={m.id} style={{ padding: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <Avatar name={m.name} color={m.avatarColor} size={42} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                          <p style={{ fontWeight: 700, margin: 0, fontSize: '15px' }}>{m.name}</p>
                          {isMemberCreator && (
                            <Badge color="var(--primary)" bg="rgba(0, 196, 140, 0.15)">👑 Creator</Badge>
                          )}
                          {isCurrentUser && (
                            <Badge color="var(--text-muted)">You</Badge>
                          )}
                          {isGhost && (
                            <Badge color="#F59E0B">Pending Sign-up</Badge>
                          )}
                        </div>
                        <div style={{ marginTop: '4px' }}>
                          {isSettled ? (
                            <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
                              ✓ Settled up ({formatCurrency(0)})
                            </span>
                          ) : (
                            <span style={{
                              fontSize: '12px',
                              fontWeight: 700,
                              color: owesGroup ? 'var(--danger)' : 'var(--primary)'
                            }}>
                              {owesGroup ? `Owes ${formatCurrency(Math.abs(bal))}` : `Gets back ${formatCurrency(bal)}`}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        {isGhost && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              const txt = `Join our SharePay group "${group?.name}"! Register here: ${window.location.origin}/register`;
                              navigator.clipboard.writeText(txt);
                              toast.success('Invite link copied!');
                            }}
                            style={{ padding: '6px 10px', fontSize: '12px' }}
                          >
                            Invite
                          </Button>
                        )}

                        {/* Creator-only Remove Button */}
                        {isCreator && !isMemberCreator && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleInitiateRemoveMember(m)}
                            style={{
                              padding: '6px 12px',
                              fontSize: '12px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <Trash2 size={13} /> Remove
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Settle Modal */}
      <Modal open={!!settleModal} onClose={() => setSettleModal(null)} title="Record Payment">
        {settleModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>
              {memberMap[settleModal.from]?.name} pays {memberMap[settleModal.to]?.name}
            </p>
            <Input label="Amount" type="number" prefix={currencySymbol} value={settleAmount}
              onChange={e => setSettleAmount(e.target.value)} />
            {parseFloat(settleAmount) > settleModal.amount && (
              <div style={{
                background: '#FEF3C7',
                border: '1px solid #F59E0B',
                borderRadius: '8px',
                padding: '12px',
                fontSize: '13px',
                color: '#92400E',
              }}>
                💡 Paying more than owed will create a Remaining Balance
              </div>
            )}
            <Button fullWidth loading={settling} onClick={handleSettle}>
              ✅ Confirm Payment
            </Button>
          </div>
        )}
      </Modal>

      {/* Remove Member Modal (Creator Only) */}
      <Modal
        open={!!memberToRemove}
        onClose={() => !removingMember && setMemberToRemove(null)}
        title="Remove Member from Group"
      >
        {memberToRemove && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '12px 14px',
              background: 'var(--bg-card2)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
            }}>
              <Avatar name={memberToRemove.name} color={memberToRemove.avatarColor} size={42} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontWeight: 700, margin: 0, fontSize: '15px' }}>{memberToRemove.name}</p>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                  {memberToRemove.isGhost ? 'Pending user (invitation)' : 'Group member'}
                </p>
              </div>
              <Badge color="#8892B0">Settled (0.00)</Badge>
            </div>

            <div style={{
              background: 'rgba(255, 68, 68, 0.06)',
              border: '1px solid rgba(255, 68, 68, 0.2)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 14px',
              fontSize: '13px',
              color: 'var(--text)',
              lineHeight: 1.5,
            }}>
              Are you sure you want to remove <strong>{memberToRemove.name}</strong> from <strong>{group?.name}</strong>?
              They will no longer have access to this group or its future expenses.
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
              <Button
                variant="ghost"
                fullWidth
                disabled={removingMember}
                onClick={() => setMemberToRemove(null)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                fullWidth
                loading={removingMember}
                onClick={handleConfirmRemoveMember}
              >
                <Trash2 size={15} /> Remove Member
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Member Modal */}
      <Modal
        open={showAddMember}
        onClose={() => !addingMember && setShowAddMember(false)}
        title="Add Member to Group"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <UserSearch
            label="Search or Add Members"
            placeholder="Search by name, email, or phone"
            excludeIds={members.map(m => m.id)}
            onSelectUser={handleAddMember}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
            <Button variant="ghost" size="sm" onClick={() => setShowAddMember(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
