// src/components/expenses/ExpenseDetail.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { getExpense, deleteExpense } from '../../services/expenseService';
import { getUserById, getUsersByIds } from '../../services/userService';
import { EXPENSE_CATEGORIES, formatCurrency } from '../../utils/balanceCalculator';
import { Card, Avatar, Button, Badge, Spinner, PageHeader, Modal } from '../common/UI';
import { EditExpenseModal } from './EditExpenseModal';
import { format } from 'date-fns';
import { collection, doc, getDocs, query, where, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { CheckCircle2, Pencil } from 'lucide-react';

export const ExpenseDetail = () => {
  const { expenseId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [expense, setExpense] = useState(null);
  const [creator, setCreator] = useState(null);
  const [users, setUsers] = useState({});
  const [balancesList, setBalancesList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [settlingAll, setSettlingAll] = useState(false);

  const load = async () => {
    try {
      const exp = await getExpense(expenseId);
      if (!exp) return navigate(-1);
      setExpense(exp);

      const [members, creatorUser, balSnap] = await Promise.all([
        getUsersByIds(exp.participantIds || []),
        exp.createdBy ? getUserById(exp.createdBy) : null,
        getDocs(query(collection(db, 'balances'), where('expenseId', '==', expenseId))),
      ]);

      const map = {};
      members.forEach(u => { map[u.id] = u; });

      // Build ghost stubs for any participant ID not resolved from Firestore
      (exp.participantIds || []).forEach(id => {
        if (map[id]) return;
        if (String(id).startsWith('ghost:') || String(id).startsWith('ghost_')) {
          const parts = String(id).split(':');
          let name = id;
          if (parts.length >= 3) {
            const type = parts[1];
            const value = parts.slice(2).join(':');
            name = type === 'email' ? value.split('@')[0] : value;
          }
          map[id] = { id, name, avatarColor: '#FF6B6B', isGhost: true };
        }
      });

      setUsers(map);
      setCreator(creatorUser);
      setBalancesList(balSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenseId]);

  const handleSettleAll = async () => {
    if (!expense || currentUser?.uid !== expense.paidBy) return;
    setSettlingAll(true);
    try {
      const balQ = query(
        collection(db, 'balances'),
        where('expenseId', '==', expenseId),
        where('isSettled', '==', false)
      );
      const balSnap = await getDocs(balQ);

      const batch = writeBatch(db);

      balSnap.docs.forEach((balDoc) => {
        const bal = balDoc.data();
        // 1. batch-update all balances docs where expenseId == this expense's id to { isSettled: true, settledAt: serverTimestamp() }
        batch.update(balDoc.ref, {
          isSettled: true,
          settledAt: serverTimestamp(),
        });

        // 2. Create one settlements doc per debtor with:
        // { type: 'full_settle', expenseId, payerId: debtorId, receiverId: paidBy, amount, status: 'settled', createdAt: serverTimestamp() }
        const settlementRef = doc(collection(db, 'settlements'));
        batch.set(settlementRef, {
          type: 'full_settle',
          expenseId: expenseId,
          payerId: bal.debtorId,
          receiverId: expense.paidBy,
          amount: bal.amount,
          status: 'settled',
          createdAt: serverTimestamp(),
        });
      });

      // Also update expense document
      batch.update(doc(db, 'expenses', expenseId), {
        isSettled: true,
        settledAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      toast.success('All splits for this expense have been settled!');
      setShowSettleModal(false);
      await load();
    } catch (err) {
      console.error('Error settling all splits:', err);
      toast.error('Failed to settle all splits: ' + (err.message || 'Unknown error'));
    } finally {
      setSettlingAll(false);
    }
  };

  // eslint-disable-next-line no-unused-vars
  const handleDelete = async () => {
    if (!window.confirm('Delete this expense?')) return;
    try {
      await deleteExpense(expenseId, expense.groupId, expense.amount);
      toast.success('Expense deleted');
      navigate(-1);
    } catch {
      toast.error('Failed to delete');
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
  const paidByName = payer?.name || 'Someone';

  const isCurrentUserPayer = currentUser?.uid === expense.paidBy;
  const isExpenseCreator = currentUser?.uid && (
    expense.createdBy ? currentUser.uid === expense.createdBy : currentUser.uid === expense.paidBy
  );
  const unsettledList = balancesList.filter(b => !b.isSettled);
  // Show Settle All button in expense ui ONLY if currentUser.uid === expense.paidBy AND at least one related balance has isSettled == false
  const canSettleAll = isCurrentUserPayer && unsettledList.length > 0;
  const unsettledAmount = unsettledList.reduce((sum, b) => sum + (b.amount || 0), 0);
  const isFullySettled = expense.isSettled || (balancesList.length > 0 && unsettledList.length === 0);

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader title="Expense Detail" onBack={() => navigate(-1)}
        right={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {canSettleAll && (
              <Button variant="primary" size="sm" onClick={() => setShowSettleModal(true)}>
                <CheckCircle2 size={15} /> Settle All
              </Button>
            )}
            {isExpenseCreator && (
              <button
                onClick={() => setIsEditOpen(true)}
                style={{
                  background: '#000000',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '8px 14px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontFamily: 'var(--font)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={e => { e.currentTarget.style.opacity = '0.85'; }}
                onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
              >
                <Pencil size={13} color="#FFFFFF" />
                <span>Edit</span>
              </button>
            )}
          </div>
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
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
            Added by {expense.createdBy === currentUser?.uid ? 'You' : ( creator?.name || creator?.email )}
          </p>
          <p style={{ fontSize: '36px', fontWeight: 800, color: 'var(--primary)' }}>
            {formatCurrency(expense.amount)}
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '8px' }}>
            {expense.date ? format(new Date(expense.date), 'EEEE, MMMM d, yyyy') : ''}
          </p>
          {isFullySettled && (
            <div style={{ marginTop: '10px' }}>
              <Badge color="var(--primary)" bg="rgba(0, 196, 140, 0.15)">✓ Fully Settled</Badge>
            </div>
          )}
        </Card>

        {/* Paid by */}
        <Card style={{ padding: '16px' }}>
          <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '12px' }}>PAID BY</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Avatar name={payer?.name} color={payer?.avatarColor} size={44} />
            <div>
              <p style={{ fontWeight: 700 }}>{payer?.uid === currentUser?.uid ? 'You' : payer?.name}</p>
              <Badge color="var(--primary)">{formatCurrency(expense.amount)}</Badge>
            </div>
          </div>
        </Card>

        {/* Splits */}
        <Card style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', margin: 0 }}>
              SPLIT ({expense.splitType?.toUpperCase()})
            </p>
            {canSettleAll && (
              <Button
                size="sm"
                variant="primary"
                onClick={() => setShowSettleModal(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '12px' }}
              >
                <CheckCircle2 size={14} /> Settle All
              </Button>
            )}
            {!canSettleAll && isFullySettled && (
              <Badge color="var(--primary)" bg="rgba(0, 196, 140, 0.15)">
                ✓ All Settled
              </Badge>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {Object.entries(expense.splits || {}).map(([uid, amount]) => {
              const u = users[uid];
              const isMe = uid === currentUser?.uid;
              const isPayer = uid === expense.paidBy;
              const isGhost = u?.isGhost || String(uid).startsWith('ghost:') || String(uid).startsWith('ghost_');
              const displayName = isMe ? 'You' : (u?.name || uid);
              const balEntry = balancesList.find(b => b.debtorId === uid);
              const isSplitSettled = isFullySettled || balEntry?.isSettled;

              return (
                <div key={uid} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Avatar name={u?.name} color={u?.avatarColor || '#FF6B6B'} size={38} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                      <p style={{ fontWeight: 600, fontSize: '14px', margin: 0 }}>{displayName}</p>
                      {isGhost && (
                        <button
                          type="button"
                          onClick={() => {
                            const txt = `Join our SharePay group! Register here: ${window.location.origin}/register`;
                            navigator.clipboard.writeText(txt);
                            window.alert('Invite link copied!');
                          }}
                          style={{
                            border: 'none', background: 'var(--primary)', color: 'white',
                            borderRadius: '10px', padding: '2px 8px', fontSize: '11px',
                            cursor: 'pointer', fontWeight: 700,
                          }}
                        >
                          Invite
                        </button>
                      )}
                    </div>
                    {isPayer ? (
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                        paid
                      </p>
                    ) : isSplitSettled ? (
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0', lineHeight: 1.4 }}>
                        {isMe ? 'You' : displayName} paid {paidByName} {formatCurrency(amount)} for{' '}
                        <Link to={`/expenses/${expenseId}`} style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>
                          {expense.description}
                        </Link>{' '}
                        <span style={{ color: 'var(--primary)', fontWeight: 700 }}>· Settled</span>
                      </p>
                    ) : (
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                        {isMe ? 'You owe' : `${displayName} owes`} {paidByName} {formatCurrency(amount)}
                        {isGhost ? ' · not registered yet' : ''}
                      </p>
                    )}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{
                      fontWeight: 700,
                      margin: 0,
                      color: isPayer ? '#9CA3AF' : (isSplitSettled ? '#9CA3AF' : (isMe ? 'var(--danger)' : 'var(--text-soft)')),
                      textDecoration: isPayer || isSplitSettled ? 'line-through' : 'none',
                    }}>
                      {formatCurrency(amount)}
                    </p>
                    {!isPayer && isSplitSettled && (
                      <span style={{ fontSize: '11px', color: 'var(--primary)', fontWeight: 600 }}>
                        ✓ Settled
                      </span>
                    )}
                  </div>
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

        {expense.editHistory && expense.editHistory.length > 0 && (
          <Card style={{ padding: '16px' }}>
            <p style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '12px', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              EDIT HISTORY
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {expense.editHistory.map((edit, idx) => {
                let dateStr = 'Recently';
                try {
                  if (edit.editedAt?.toDate) {
                    dateStr = format(edit.editedAt.toDate(), 'MMM d, yyyy · h:mm a');
                  } else if (edit.editedAt) {
                    dateStr = format(new Date(edit.editedAt), 'MMM d, yyyy · h:mm a');
                  }
                } catch {
                  dateStr = 'Recently';
                }

                return (
                  <div
                    key={idx}
                    style={{
                      padding: '10px 12px',
                      background: 'var(--surface2, #f5f5f7)',
                      borderRadius: '10px',
                      border: '1px solid var(--border, #eee)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)' }}>
                        {edit.editedBy || 'User'}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {dateStr}
                      </span>
                    </div>
                    {edit.fields && edit.fields.length > 0 && (
                      <p style={{ fontSize: '12px', color: 'var(--text-secondary, #555)', margin: 0 }}>
                        Edited: <strong>{edit.fields.join(', ')}</strong>
                      </p>
                    )}
                    {edit.summary && (
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>
                        {edit.summary}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        )}
      </div>

      {/* Settle All Confirmation Modal */}
      <Modal
        open={showSettleModal}
        onClose={() => !settlingAll && setShowSettleModal(false)}
        title="Settle All Splits"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{
            padding: '14px',
            background: 'var(--bg-card2)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border)',
          }}>
            <p style={{ fontWeight: 700, margin: 0, fontSize: '15px' }}>{expense.description}</p>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
              Paid by <strong>{paidByName}</strong> · Total to settle: <strong style={{ color: 'var(--primary)' }}>{formatCurrency(unsettledAmount)}</strong>
            </p>
          </div>

          <div>
            <p style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
              Unsettled Splits ({unsettledList.length}):
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {unsettledList.map((bal) => {
                const u = users[bal.debtorId];
                return (
                  <div
                    key={bal.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      background: 'var(--surface2)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Avatar name={u?.name} color={u?.avatarColor} size={30} />
                      <span style={{ fontSize: '14px', fontWeight: 600 }}>{u?.name || bal.debtorId}</span>
                    </div>
                    <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--danger)' }}>
                      {formatCurrency(bal.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{
            background: 'rgba(0, 196, 140, 0.08)',
            border: '1px solid rgba(0, 196, 140, 0.2)',
            borderRadius: 'var(--radius-md)',
            padding: '12px',
            fontSize: '13px',
            color: 'var(--text)',
            lineHeight: 1.5,
          }}>
            This will mark all remaining participant balances for this expense as settled and record the settlements.
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
            <Button
              variant="ghost"
              fullWidth
              disabled={settlingAll}
              onClick={() => setShowSettleModal(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              fullWidth
              loading={settlingAll}
              onClick={handleSettleAll}
            >
              <CheckCircle2 size={16} /> Confirm Settle All
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Modal */}
      {expense && (
        <EditExpenseModal
          expense={expense}
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          onSaved={() => {
            setIsEditOpen(false);
            load();
          }}
        />
      )}
    </div>
  );
};
