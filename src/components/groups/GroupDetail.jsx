// src/components/groups/GroupDetail.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { getGroup, getGroupExpenses } from '../../services/groupService';
import { getUsersByIds } from '../../services/userService';
import { recordSettlement } from '../../services/settlementService';
import { recalculateBalances, simplifyDebts, formatCurrency } from '../../utils/balanceCalculator';
import { EXPENSE_CATEGORIES } from '../../utils/balanceCalculator';
import { Card, Avatar, Button, Badge, Spinner, EmptyState, Modal, Input, PageHeader } from '../common/UI';
import { format } from 'date-fns';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../services/firebase';

export const GroupDetail = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [members, setMembers] = useState([]);
  const [balances, setBalances] = useState({});
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('expenses');
  const [settleModal, setSettleModal] = useState(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settling, setSettling] = useState(false);

  const load = async () => {
    try {
      const [g, exps] = await Promise.all([getGroup(groupId), getGroupExpenses(groupId)]);
      if (!g) return navigate('/groups');
      setGroup(g);
      setExpenses(exps);

      const mbrs = await getUsersByIds(g.memberIds);
      setMembers(mbrs);
      const memberMap = {};
      mbrs.forEach(m => { memberMap[m.id] = m; });

      // Calculate group balances
      const balQ1 = await getDocs(query(collection(db, 'balances'), where('groupId', '==', groupId), where('isSettled', '==', false)));
      const allBals = balQ1.docs.map(d => ({ id: d.id, ...d.data() }));

      // Build group-level balance map
      const groupBalMap = {};
      mbrs.forEach(m => { groupBalMap[m.id] = {}; });
      allBals.forEach(({ debtorId, creditorId, amount }) => {
        if (!groupBalMap[debtorId]) groupBalMap[debtorId] = {};
        if (!groupBalMap[creditorId]) groupBalMap[creditorId] = {};
        groupBalMap[debtorId][creditorId] = (groupBalMap[debtorId][creditorId] || 0) - amount;
        groupBalMap[creditorId][debtorId] = (groupBalMap[creditorId][debtorId] || 0) + amount;
      });

      // Net balance per member (how much they owe/are owed overall)
      const netPerMember = {};
      mbrs.forEach(m => {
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

      {/* Group summary */}
      <div style={{ padding: '16px' }}>
        <Card style={{
          background: 'linear-gradient(135deg, #EEF8F0 0%, #F9FCF7 100%)',
          border: '1px solid var(--border)', marginBottom: '16px', padding: '20px',
        }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Total group spending</p>
          <p style={{ fontSize: '28px', fontWeight: 800, color: 'var(--primary)', marginBottom: '12px' }}>
            {formatCurrency(group?.totalExpenses || 0)}
          </p>
          <div style={{ display: 'flex', gap: '-8px' }}>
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
          {['expenses', 'balances', 'settle'].map(t => (
            <button key={t} onClick={() => setActiveTab(t)}
              style={{
                flex: 1, padding: '10px', borderRadius: '10px', fontWeight: 600,
                fontSize: '13px', cursor: 'pointer', transition: 'all 0.2s', textTransform: 'capitalize',
                background: activeTab === t ? 'var(--bg-card)' : 'transparent',
                color: activeTab === t ? 'var(--text)' : 'var(--text-muted)',
                border: activeTab === t ? '1px solid var(--border)' : 'none',
              }}>{t}</button>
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
                return (
                  <Card key={exp.id} onClick={() => navigate(`/expenses/${exp.id}`)} style={{ padding: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: 42, height: 42, borderRadius: '12px',
                        background: 'var(--bg-card2)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px',
                      }}>{cat?.emoji || '📦'}</div>
                      <div style={{ flex: 1 }}>
                        <p style={{ fontWeight: 600 }}>{exp.description}</p>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {payer?.name || 'Someone'} paid · {format(new Date(exp.date), 'MMM d')}
                        </p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontWeight: 700 }}>{formatCurrency(exp.amount)}</p>
                        <p style={{ fontSize: '12px', color: iPaid ? 'var(--primary)' : 'var(--danger)' }}>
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
        {activeTab === 'balances' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {members.map(m => {
              const bal = balances[m.id] || 0;
              if (Math.abs(bal) < 0.01) return (
                <Card key={m.id} style={{ padding: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Avatar name={m.name} color={m.avatarColor} size={40} />
                    <div style={{ flex: 1 }}>
                      <p style={{ fontWeight: 600 }}>{m.name}</p>
                    </div>
                    <Badge color="#8892B0">Settled up</Badge>
                  </div>
                </Card>
              );
              const owesGroup = bal < 0;
              return (
                <Card key={m.id} style={{ padding: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Avatar name={m.name} color={m.avatarColor} size={40} />
                    <div style={{ flex: 1 }}>
                      <p style={{ fontWeight: 600 }}>{m.name}</p>
                      <p style={{ fontSize: '12px', color: owesGroup ? 'var(--danger)' : 'var(--primary)' }}>
                        {owesGroup ? 'owes group' : 'Paid for group'}
                      </p>
                    </div>
                    <p style={{ fontWeight: 800, color: owesGroup ? 'var(--danger)' : 'var(--primary)' }}>
                      {formatCurrency(bal)}
                    </p>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* Settle tab */}
        {activeTab === 'settle' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>
              Suggested settlements to balance all debts:
            </p>
            {transactions.length === 0 ? (
              <EmptyState emoji="🎉" title="All settled up!" subtitle="No outstanding balances in this group" />
            ) : (
              transactions.map((t, i) => {
                const fromUser = memberMap[t.from];
                const toUser = memberMap[t.to];
                return (
                  <Card key={i} style={{ padding: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Avatar name={fromUser?.name} color={fromUser?.avatarColor} size={36} />
                      <div style={{ flex: 1 }}>
                        <p style={{ fontSize: '14px', fontWeight: 600 }}>
                          {fromUser?.name} → {toUser?.name}
                        </p>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {formatCurrency(t.amount)}
                        </p>
                      </div>
                      <Button size="sm" onClick={() => { setSettleModal(t); setSettleAmount(t.amount.toString()); }}>
                        Record
                      </Button>
                    </div>
                  </Card>
                );
              })
            )}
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
            <Input label="Amount" type="number" prefix="Rs." value={settleAmount}
              onChange={e => setSettleAmount(e.target.value)} />
            <Button fullWidth loading={settling} onClick={handleSettle}>
              ✅ Confirm Payment
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
};
