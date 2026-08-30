// src/components/groups/GroupDetail.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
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
import { Trash2, UserPlus } from 'lucide-react';


export const GroupDetail = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { currentUser, currencySymbol } = useAuth();

  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [members, setMembers] = useState([]);
  const [creators, setCreators] = useState({});
  const [balances, setBalances] = useState({});
  const [transactions, setTransactions] = useState([]);
  const [unsettledBalances, setUnsettledBalances] = useState([]);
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
      const balQ1 = await getDocs(query(collection(db, 'balances'), where('groupId', '==', groupId), where('isSettled', '==', false)));
      const allBals = balQ1.docs.map(d => ({ id: d.id, ...d.data() }));
      
      // Store all unsettled balances for display in settle tab
      setUnsettledBalances(allBals);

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
          {['expenses', 'balances', 'settle', 'members'].map(t => (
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
