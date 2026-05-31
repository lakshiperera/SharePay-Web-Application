// src/components/expenses/ExpenseDetail.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { getExpense, deleteExpense } from '../../services/expenseService';
import { getUsersByIds } from '../../services/userService';
import { EXPENSE_CATEGORIES, formatCurrency } from '../../utils/balanceCalculator';
import { Card, Avatar, Button, Badge, Spinner, PageHeader } from '../common/UI';
import { format } from 'date-fns';

export const ExpenseDetail = () => {
  const { expenseId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [expense, setExpense] = useState(null);
  const [users, setUsers] = useState({});
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const exp = await getExpense(expenseId);
        if (!exp) return navigate(-1);
        setExpense(exp);
        const members = await getUsersByIds(exp.participantIds || []);
        const map = {};
        members.forEach(u => { map[u.id] = u; });
        setUsers(map);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [expenseId]);

  const handleDelete = async () => {
    if (!window.confirm('Delete this expense?')) return;
    setDeleting(true);
    try {
      await deleteExpense(expenseId, expense.groupId, expense.amount);
      toast.success('Expense deleted');
      navigate(-1);
    } catch {
      toast.error('Failed to delete');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
      <Spinner size={32} color="var(--primary)" />
    </div>
  );
  if (!expense) return null;

  const cat = EXPENSE_CATEGORIES.find(c => c.value === expense.category);
  const payer = users[expense.paidBy];

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader title="Expense Detail" onBack={() => navigate(-1)}
        right={
          expense.paidBy === currentUser.uid && (
            <Button variant="danger" size="sm" loading={deleting} onClick={handleDelete}>Delete</Button>
          )
        }
      />
      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>

        {/* Main card */}
        <Card style={{ padding: '24px', textAlign: 'center' }}>
          <div style={{
            width: 60, height: 60, borderRadius: '16px', background: 'var(--bg-card2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '28px', margin: '0 auto 12px',
          }}>{cat?.emoji || '📦'}</div>
          <h2 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '8px' }}>{expense.description}</h2>
          <p style={{ fontSize: '36px', fontWeight: 800, color: 'var(--primary)' }}>
            {formatCurrency(expense.amount)}
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '8px' }}>
            {expense.date ? format(new Date(expense.date), 'EEEE, MMMM d, yyyy') : ''}
          </p>
        </Card>

        {/* Paid by */}
        <Card style={{ padding: '16px' }}>
          <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '12px' }}>PAID BY</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Avatar name={payer?.name} color={payer?.avatarColor} size={44} />
            <div>
              <p style={{ fontWeight: 700 }}>{payer?.uid === currentUser.uid ? 'You' : payer?.name}</p>
              <Badge color="var(--primary)">{formatCurrency(expense.amount)}</Badge>
            </div>
          </div>
        </Card>

        {/* Splits */}
        <Card style={{ padding: '16px' }}>
          <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '12px' }}>
            SPLIT ({expense.splitType?.toUpperCase()})
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {Object.entries(expense.splits || {}).map(([uid, amount]) => {
              const u = users[uid];
              const isMe = uid === currentUser.uid;
              const isPayer = uid === expense.paidBy;
              return (
                <div key={uid} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Avatar name={u?.name} color={u?.avatarColor} size={38} />
                  <div style={{ flex: 1 }}>
                    <p style={{ fontWeight: 600, fontSize: '14px' }}>{isMe ? 'You' : u?.name}</p>
                    <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {isPayer ? 'paid' : 'owes'}
                    </p>
                  </div>
                  <p style={{
                    fontWeight: 700,
                    color: isPayer ? 'var(--primary)' : (isMe ? 'var(--danger)' : 'var(--text-soft)'),
                  }}>
                    {formatCurrency(amount)}
                  </p>
                </div>
              );
            })}
          </div>
        </Card>

        {expense.notes && (
          <Card style={{ padding: '16px' }}>
            <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px' }}>NOTES</p>
            <p style={{ color: 'var(--text-soft)' }}>{expense.notes}</p>
          </Card>
        )}
      </div>
    </div>
  );
};
