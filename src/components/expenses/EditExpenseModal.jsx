import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { editExpense, SPLIT_TYPES, calculateSplits } from '../../services/expenseService';
import { getUsersByIds } from '../../services/userService';
import { EXPENSE_CATEGORIES } from '../../utils/balanceCalculator';
import { Button, Input, Card, Avatar } from '../common/UI';

export const EditExpenseModal = ({ expense, isOpen, onClose, onSaved }) => {
  const { currentUser, userProfile } = useAuth();
  const [loading, setLoading] = useState(false);

  // Form state
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('food');
  const [paidBy, setPaidBy] = useState('');
  const [splitType, setSplitType] = useState(SPLIT_TYPES.EQUAL);
  const [participants, setParticipants] = useState([]);

  // Initialize form when expense changes and modal opens
  useEffect(() => {
    if (!isOpen || !expense) return;

    setDescription(expense.description || '');
    setAmount(expense.amount?.toString() || '');
    setCategory(expense.category || 'food');
    setPaidBy(expense.paidBy || '');
    setSplitType(expense.splitType || SPLIT_TYPES.EQUAL);

    // Map splits back to participants array
    const mapSplitsToParticipants = async () => {
      const uids = Object.keys(expense.splits || {});
      if (uids.length === 0) {
        setParticipants([]);
        return;
      }

      try {
        const users = await getUsersByIds(uids);
        const mapped = uids.map(uid => {
          const user = users.find(u => u.id === uid);
          return {
            uid,
            name: user?.name || 'Unknown User',
            color: user?.avatarColor || '#6366f1',
            amount: expense.splitType === SPLIT_TYPES.EXACT ? (expense.splits[uid] || 0).toString() : '',
            percentage: expense.splitType === SPLIT_TYPES.PERCENTAGE ? ((expense.splits[uid] / expense.amount * 100) || 0).toString() : '',
          };
        });
        setParticipants(mapped);
      } catch (err) {
        console.error('Failed to fetch participant names:', err);
        toast.error('Failed to load participant names');
      }
    };

    mapSplitsToParticipants();
  }, [isOpen, expense]);

  const removeParticipant = (uid) => {
    if (participants.length <= 2) {
      toast.error('At least 2 participants required');
      return;
    }
    if (uid === currentUser.uid && participants.find(p => p.uid === currentUser.uid)) {
      toast.error('Cannot remove payer');
      return;
    }
    setParticipants(prev => prev.filter(p => p.uid !== uid));
  };

  const updateParticipant = (uid, key, val) => {
    setParticipants(prev => prev.map(p => p.uid === uid ? { ...p, [key]: val } : p));
  };

  const getEqualShare = () => {
    if (!amount || !participants.length) return '0.00';
    return (parseFloat(amount) / participants.length).toFixed(2);
  };

  const validateSplit = () => {
    if (splitType === SPLIT_TYPES.EXACT) {
      const total = participants.reduce((s, p) => s + parseFloat(p.amount || 0), 0);
      if (Math.abs(total - parseFloat(amount)) > 0.01) {
        toast.error(`Splits (${total.toFixed(2)}) must equal total (${parseFloat(amount).toFixed(2)})`);
        return false;
      }
    }
    if (splitType === SPLIT_TYPES.PERCENTAGE) {
      const total = participants.reduce((s, p) => s + parseFloat(p.percentage || 0), 0);
      if (Math.abs(total - 100) > 0.01) {
        toast.error(`Percentages must sum to 100 (currently ${total})`);
        return false;
      }
    }
    return true;
  };

  const handleSave = async () => {
    if (!description.trim()) return toast.error('Description required');
    if (!amount || parseFloat(amount) <= 0) return toast.error('Valid amount required');
    if (participants.length < 2) return toast.error('Add at least 2 participants');
    if (!validateSplit()) return;

    setLoading(true);
    try {
      await editExpense(expense.id, {
        description: description.trim(),
        amount: parseFloat(amount),
        splitType,
        participants,
        category,
      }, currentUser.uid, userProfile?.name || 'Unknown');

      toast.success('Expense updated!');
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error('Failed to update expense');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgb(244, 247, 251)',
          zIndex: 999,
          animation: 'fadeIn 0.3s ease-out',
        }}
      />

      {/* Modal Card */}
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          maxHeight: '90vh',
          backgroundColor: 'var(--bg-card)',
          borderRadius: '20px 20px 0 0',
          zIndex: 1000,
          display: 'flex',
          flexDirection: 'column',
          animation: 'slideUp 0.3s ease-out',
        }}
      >
        {/* Header */}
        <div style={{
          padding: '20px 16px',
          borderBottom: '1px solid var(--border)',
        }}>
          <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0,display: 'flex',
          justifyContent: 'center',}}>Edit Expense</h2>
          <button
            onClick={onClose}
            style={{
              fontSize: '24px',
              justifyContent : 'horizontal',
              background: '#eb1717', // 👈 Changes color on hover!
              border: 'none',
              cursor: 'pointer',
              color: 'black',
              padding: '4px 8px'
              ,
            }}
          >
            ×
          </button>
        </div>

        {/* Scrollable Content */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px',
          display: 'grid',
          flexDirection: 'column',
          gap: '20px',
        }}>
          {/* Description */}
          <Input
            label="Reason for expense"
            placeholder="e.g. Dinner at KFC"
            value={description}
            onChange={e => setDescription(e.target.value)}
          />

          {/* Amount */}
          <Input
            label="Total Amount"
            type="number"
            placeholder="0.00"
            prefix="Rs."
            value={amount}
            onChange={e => setAmount(e.target.value)}
          />

          {/* Category */}
          <div>
            <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)', display: 'block', marginBottom: '8px' }}>
              Category
            </label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {EXPENSE_CATEGORIES.map(c => (
                <button
                  key={c.value}
                  onClick={() => setCategory(c.value)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '10px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    background: category === c.value ? 'var(--primary)22' : 'var(--bg-card2)',
                    color: category === c.value ? 'var(--primary)' : 'var(--text-muted)',
                    border: `1px solid ${category === c.value ? 'var(--primary)' : 'var(--border)'}`,
                  }}
                >
                  {c.emoji} {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Participants */}
          <div>
            <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)', display: 'block', marginBottom: '8px' }}>
              Participants ({participants.length})
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {participants.map(p => (
                <Card key={p.uid} style={{ padding: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Avatar name={p.name} color={p.color} size={36} />
                    <div style={{ flex: 1 }}>
                      <p style={{ fontWeight: 600, fontSize: '14px' }}>
                        {p.uid === currentUser.uid ? 'You' : p.name}
                      </p>
                      {splitType === SPLIT_TYPES.EQUAL && (
                        <p style={{ fontSize: '12px', color: 'var(--primary)' }}>
                          Rs. {getEqualShare()}
                        </p>
                      )}
                    </div>
                    {splitType === SPLIT_TYPES.EXACT && (
                      <input
                        type="number"
                        placeholder="0.00"
                        value={p.amount}
                        onChange={e => updateParticipant(p.uid, 'amount', e.target.value)}
                        style={{
                          width: '90px',
                          padding: '8px',
                          background: 'var(--bg)',
                          border: '1px solid var(--border)',
                          borderRadius: '8px',
                          color: 'var(--text)',
                          textAlign: 'right',
                          fontSize: '14px',
                        }}
                      />
                    )}
                    {splitType === SPLIT_TYPES.PERCENTAGE && (
                      <input
                        type="number"
                        placeholder="0"
                        value={p.percentage}
                        onChange={e => updateParticipant(p.uid, 'percentage', e.target.value)}
                        style={{
                          width: '70px',
                          padding: '8px',
                          background: 'var(--bg)',
                          border: '1px solid var(--border)',
                          borderRadius: '8px',
                          color: 'var(--text)',
                          textAlign: 'right',
                          fontSize: '14px',
                        }}
                      />
                    )}
                    {participants.length > 2 && p.uid !== paidBy && (
                      <button
                        onClick={() => removeParticipant(p.uid)}
                        style={{
                          color: 'var(--danger)',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: '18px',
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          </div>

          {/* Split Type */}
          <div>
            <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)', display: 'block', marginBottom: '8px' }}>
              Split Method
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              {[
                { v: SPLIT_TYPES.EQUAL, label: '⚖️ Equal' },
                { v: SPLIT_TYPES.EXACT, label: '💰 Exact' },
                { v: SPLIT_TYPES.PERCENTAGE, label: '% Percent' },
              ].map(({ v, label }) => (
                <button
                  key={v}
                  onClick={() => setSplitType(v)}
                  style={{
                    flex: 1,
                    padding: '10px',
                    borderRadius: '10px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    background: splitType === v ? 'var(--primary)22' : 'var(--bg-card2)',
                    color: splitType === v ? 'var(--primary)' : 'var(--text-muted)',
                    border: `1px solid ${splitType === v ? 'var(--primary)' : 'var(--border)'}`,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Paid by (Read-only) */}
          <div>
            <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)', display: 'block', marginBottom: '8px' }}>
              Paid by
            </label>
            <div style={{
              padding: '13px',
              background: 'var(--bg-card2)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              color: 'var(--text)',
              fontSize: '15px',
            }}>
              {participants.find(p => p.uid === paidBy)?.name === undefined 
                ? 'You'
                : (paidBy === currentUser.uid ? 'You' : participants.find(p => p.uid === paidBy)?.name)}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Bar */}
        <div
          style={{
            display: 'flex',
            padding: '16px',
            justifyContent: 'center',
            borderTop: '1px solid var(--border)',
            width: '100%',
            gap: '12px',
            background: 'var(--bg-card)',
          }}
        >
          
          <Button
          
            size="lg"
            loading={loading}
            onClick={handleSave}
          style={{ padding: '10px 0', maxWidth: '150px', width: '100%' }}
  
          >
            Save Changes
          </Button>
          <Button
            variant="outline"
            onClick={onClose}
            style={{ padding: '10px 0', maxWidth: '150px', width: '100%' }}
          >
            Cancel
          </Button>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }

        @keyframes slideUp {
          from {
            transform: translateY(100%);
          }
          to {
            transform: translateY(0);
          }
        }
      `}</style>
    </>
  );
};
