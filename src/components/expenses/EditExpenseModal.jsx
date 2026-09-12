// src/components/expenses/EditExpenseModal.jsx
import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { editExpense, SPLIT_TYPES } from '../../services/expenseService';
import { getUsersByIds } from '../../services/userService';
import { CATEGORIES } from '../../utils/balanceCalculator';
import { Avatar, Spinner } from '../common/UI';

export const EditExpenseModal = ({ expense, isOpen, onClose, onSaved }) => {
  const { currentUser, userProfile, currencySymbol, formatCurrency } = useAuth();
  const [loading, setLoading] = useState(false);

  // Form state
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('food');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [splitType, setSplitType] = useState(SPLIT_TYPES.EQUAL);
  const [participants, setParticipants] = useState([]);

  // Initialize form when expense changes and modal opens
  useEffect(() => {
    if (!isOpen || !expense) return;

    setDescription(expense.description || '');
    setAmount(expense.amount !== undefined ? expense.amount.toString() : '');
    setCategory(expense.category || 'food');
    setPaidBy(expense.paidBy || currentUser?.uid || '');
    setSplitType(expense.splitType || SPLIT_TYPES.EQUAL);
    setNotes(expense.notes || '');

    const expenseDate = expense.date 
      ? (expense.date.includes('T') ? expense.date.split('T')[0] : expense.date) 
      : new Date().toISOString().split('T')[0];
    setDate(expenseDate);

    // Map splits or participantIds back to participants array
    const loadParticipants = async () => {
      const uids = expense.participantIds && expense.participantIds.length > 0
        ? expense.participantIds
        : Object.keys(expense.splits || {});

      if (uids.length === 0) {
        setParticipants([]);
        return;
      }

      try {
        const users = await getUsersByIds(uids);
        const userMap = {};
        users.forEach(u => { userMap[u.id] = u; });

        const mapped = uids.map(uid => {
          const u = userMap[uid];
          const splitAmt = expense.splits ? (expense.splits[uid] || 0) : 0;
          let name = u?.name || 'Unknown';
          if (!u && (uid.startsWith('ghost:') || uid.startsWith('ghost_'))) {
            const parts = uid.split(':');
            name = parts.length >= 3 ? parts[2] : uid;
          }
          return {
            uid,
            name: uid === currentUser?.uid ? (userProfile?.name || 'You') : name,
            color: u?.avatarColor || '#FF6B6B',
            amount: splitAmt > 0 ? splitAmt.toString() : '',
            percentage: expense.amount && splitAmt > 0
              ? ((splitAmt / expense.amount) * 100).toFixed(0)
              : '',
          };
        });
        setParticipants(mapped);
      } catch (err) {
        console.error('Error loading participants for edit:', err);
      }
    };

    loadParticipants();
  }, [isOpen, expense, currentUser, userProfile]);

  const removeParticipant = (uid) => {
    if (participants.length <= 2) {
      toast.error('At least 2 participants required');
      return;
    }
    if (uid === paidBy) {
      toast.error('Cannot remove the payer. Change payer first.');
      return;
    }
    setParticipants(prev => prev.filter(p => p.uid !== uid));
  };

  const updateParticipant = (uid, key, val) => {
    setParticipants(prev => prev.map(p => p.uid === uid ? { ...p, [key]: val } : p));
  };

  // Calculations
  const totalAmt = parseFloat(amount) || 0;

  const equalShare = useMemo(() => {
    if (!totalAmt || !participants.length) return 0;
    return totalAmt / participants.length;
  }, [totalAmt, participants.length]);

  const exactTotal = useMemo(() =>
    participants.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0),
    [participants]
  );

  const pctTotal = useMemo(() =>
    participants.reduce((s, p) => s + (parseFloat(p.percentage) || 0), 0),
    [participants]
  );

  const exactRemaining = useMemo(() => totalAmt - exactTotal, [totalAmt, exactTotal]);
  const pctRemaining = useMemo(() => 100 - pctTotal, [pctTotal]);

  const splitOk = useMemo(() => {
    if (splitType === SPLIT_TYPES.EQUAL) return true;
    if (splitType === SPLIT_TYPES.EXACT) return Math.abs(exactRemaining) < 0.01;
    if (splitType === SPLIT_TYPES.PERCENTAGE) return Math.abs(pctRemaining) < 0.01;
    return true;
  }, [splitType, exactRemaining, pctRemaining]);

  const fillRemainder = () => {
    const others = participants.slice(0, -1);
    const last = participants[participants.length - 1];
    if (!last) return;
    if (splitType === SPLIT_TYPES.EXACT) {
      const s = others.reduce((a, p) => a + (parseFloat(p.amount) || 0), 0);
      updateParticipant(last.uid, 'amount', Math.max(0, totalAmt - s).toFixed(2));
    } else {
      const s = others.reduce((a, p) => a + (parseFloat(p.percentage) || 0), 0);
      updateParticipant(last.uid, 'percentage', Math.max(0, 100 - s).toFixed(0));
    }
  };

  const validateSplit = () => {
    if (splitType === SPLIT_TYPES.EXACT && !splitOk) {
      toast.error(`Splits (${formatCurrency(exactTotal)}) must equal total (${formatCurrency(totalAmt)})`);
      return false;
    }
    if (splitType === SPLIT_TYPES.PERCENTAGE && !splitOk) {
      toast.error(`Percentages must sum to 100% (currently ${pctTotal.toFixed(1)}%)`);
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!description.trim()) return toast.error('Description required');
    if (!totalAmt || totalAmt <= 0) return toast.error('Valid amount required');
    if (participants.length < 2) return toast.error('At least 2 participants required');
    if (!validateSplit()) return;

    setLoading(true);
    try {
      await editExpense(
        expense.id,
        {
          description: description.trim(),
          amount: totalAmt,
          paidBy,
          splitType,
          participants,
          category,
          date: new Date(date).toISOString(),
          notes: notes.trim(),
        },
        currentUser.uid,
        userProfile?.name || 'User'
      );
      toast.success('Expense updated successfully!');
      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      console.error('Error updating expense:', err);
      toast.error(err.message || 'Failed to update expense');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const fieldLabel = {
    fontSize: '12px',
    fontWeight: 700,
    color: '#888',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    marginBottom: '8px',
    display: 'block',
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.55)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2000,
        padding: '16px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '520px',
          maxHeight: '90vh',
          background: '#FFFFFF',
          borderRadius: '20px',
          boxShadow: '0 12px 40px rgba(0,0,0,0.2)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'fadeUp 0.2s ease',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '18px 20px',
          borderBottom: '1px solid #f0f0f0',
        }}>
          <h2 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: '#111' }}>
            Edit Expense
          </h2>
          <button
            onClick={onClose}
            style={{
              background: '#f5f5f7',
              border: 'none',
              borderRadius: '50%',
              width: 32,
              height: 32,
              cursor: 'pointer',
              color: '#666',
              fontSize: '18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ×
          </button>
        </div>

        {/* Form Body */}
        <div style={{
          padding: '20px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
        }}>
          {/* Description */}
          <div>
            <label style={fieldLabel}>Description</label>
            <input
              type="text"
              placeholder="e.g. Dinner with friends"
              value={description}
              onChange={e => setDescription(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: '12px',
                border: '1.5px solid #e0e0e0',
                fontSize: '15px',
                fontWeight: 600,
                color: '#111',
                outline: 'none',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Amount */}
          <div>
            <label style={fieldLabel}>Total Amount</label>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 14px',
              borderRadius: '12px',
              border: '1.5px solid #e0e0e0',
              background: '#fcfcfd',
            }}>
              <span style={{ fontSize: '18px', fontWeight: 800, color: '#888', marginRight: '8px' }}>
                {currencySymbol}
              </span>
              <input
                type="number"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                style={{
                  width: '100%',
                  border: 'none',
                  outline: 'none',
                  fontSize: '22px',
                  fontWeight: 800,
                  color: '#111',
                  background: 'transparent',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          </div>

          {/* Category */}
          <div>
            <label style={fieldLabel}>Category</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
              {CATEGORIES.map(c => {
                const active = category === c.value;
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setCategory(c.value)}
                    style={{
                      padding: '8px 4px',
                      borderRadius: '10px',
                      border: `1.5px solid ${active ? '#6C63FF' : '#eee'}`,
                      background: active ? '#6C63FF12' : '#fafafa',
                      color: active ? '#6C63FF' : '#555',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '2px',
                      fontFamily: 'inherit',
                    }}
                  >
                    <span style={{ fontSize: '18px' }}>{c.emoji}</span>
                    <span>{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paid By */}
          <div>
            <label style={fieldLabel}>Paid by</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {participants.map(p => {
                const active = paidBy === p.uid;
                return (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={() => setPaidBy(p.uid)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '20px',
                      border: `1.5px solid ${active ? '#6C63FF' : '#ddd'}`,
                      background: active ? '#6C63FF12' : '#fafafa',
                      color: active ? '#6C63FF' : '#333',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                    }}
                  >
                    <Avatar name={p.name} color={p.color} size={20} />
                    <span>{p.uid === currentUser.uid ? 'You' : p.name}</span>
                    {active && <span style={{ fontSize: '12px' }}>✓</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Split Method */}
          <div>
            <label style={fieldLabel}>Split Method</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              {[
                { v: SPLIT_TYPES.EQUAL, emoji: '⚖️', label: 'Equally' },
                { v: SPLIT_TYPES.EXACT, emoji: '💰', label: 'Exact' },
                { v: SPLIT_TYPES.PERCENTAGE, emoji: '%', label: 'Percent' },
              ].map(({ v, emoji, label }) => {
                const active = splitType === v;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setSplitType(v)}
                    style={{
                      flex: 1,
                      padding: '10px 6px',
                      borderRadius: '12px',
                      border: `1.5px solid ${active ? '#6C63FF' : '#ddd'}`,
                      background: active ? '#6C63FF12' : '#fafafa',
                      color: active ? '#6C63FF' : '#555',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '3px',
                      fontFamily: 'inherit',
                    }}
                  >
                    <span>{emoji}</span>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Participants / Split breakdown */}
          <div>
            <label style={fieldLabel}>Participants ({participants.length})</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {participants.map(p => (
                <div
                  key={p.uid}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    background: '#f8f8fa',
                    border: '1px solid #ebebef',
                  }}
                >
                  <Avatar name={p.name} color={p.color} size={32} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontWeight: 700, fontSize: '14px', margin: 0, color: '#111' }}>
                      {p.uid === currentUser.uid ? 'You' : p.name}
                    </p>
                    {splitType === SPLIT_TYPES.EQUAL && (
                      <p style={{ fontSize: '12px', color: '#6C63FF', fontWeight: 600, margin: '2px 0 0' }}>
                        {formatCurrency(equalShare)}
                      </p>
                    )}
                  </div>

                  {splitType === SPLIT_TYPES.EXACT && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{ fontSize: '13px', color: '#888' }}>{currencySymbol}</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={p.amount}
                        onChange={e => updateParticipant(p.uid, 'amount', e.target.value)}
                        style={{
                          width: '84px',
                          padding: '6px 8px',
                          background: '#fff',
                          border: '1px solid #ddd',
                          borderRadius: '8px',
                          color: '#111',
                          textAlign: 'right',
                          fontSize: '14px',
                          fontFamily: 'inherit',
                          outline: 'none',
                        }}
                      />
                    </div>
                  )}

                  {splitType === SPLIT_TYPES.PERCENTAGE && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <input
                        type="number"
                        inputMode="decimal"
                        placeholder="0"
                        value={p.percentage}
                        onChange={e => updateParticipant(p.uid, 'percentage', e.target.value)}
                        style={{
                          width: '60px',
                          padding: '6px 8px',
                          background: '#fff',
                          border: '1px solid #ddd',
                          borderRadius: '8px',
                          color: '#111',
                          textAlign: 'right',
                          fontSize: '14px',
                          fontFamily: 'inherit',
                          outline: 'none',
                        }}
                      />
                      <span style={{ fontSize: '13px', color: '#888' }}>%</span>
                      {totalAmt > 0 && p.percentage && (
                        <span style={{ fontSize: '11px', color: '#6C63FF', minWidth: '46px', textAlign: 'right', fontWeight: 600 }}>
                          {formatCurrency((totalAmt * parseFloat(p.percentage || 0)) / 100)}
                        </span>
                      )}
                    </div>
                  )}

                  {participants.length > 2 && p.uid !== paidBy && (
                    <button
                      type="button"
                      onClick={() => removeParticipant(p.uid)}
                      style={{
                        color: '#ff4d4f',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '18px',
                        lineHeight: 1,
                        padding: '2px 4px',
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Split validation meter for Exact / Percentage */}
            {splitType !== SPLIT_TYPES.EQUAL && totalAmt > 0 && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '10px',
                marginTop: '10px',
                background: splitOk ? '#2ECC7114' : '#FF4D4F14',
                border: `1px solid ${splitOk ? '#2ECC71' : '#FF4D4F'}`,
              }}>
                <span style={{ fontSize: '13px', fontWeight: 600, flex: 1, color: splitOk ? '#2ECC71' : '#FF4D4F' }}>
                  {splitType === SPLIT_TYPES.EXACT
                    ? (splitOk ? '✓ Splits balance!' : `Remaining: ${formatCurrency(Math.abs(exactRemaining))} ${exactRemaining > 0 ? 'unallocated' : 'over'}`)
                    : (splitOk ? '✓ 100% allocated!' : `Remaining: ${Math.abs(pctRemaining).toFixed(1)}% ${pctRemaining > 0 ? 'unallocated' : 'over'}`)}
                </span>
                {!splitOk && participants.length > 1 && (
                  <button
                    type="button"
                    onClick={fillRemainder}
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#6C63FF',
                      background: '#6C63FF15',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '4px 10px',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                    }}
                  >
                    Auto-fill
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Date */}
          <div>
            <label style={fieldLabel}>Date</label>
            <input
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: '12px',
                border: '1.5px solid #e0e0e0',
                fontSize: '14px',
                color: '#111',
                outline: 'none',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Notes */}
          <div>
            <label style={fieldLabel}>Notes (optional)</label>
            <textarea
              placeholder="Add details or notes..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={2}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: '12px',
                border: '1.5px solid #e0e0e0',
                fontSize: '14px',
                color: '#111',
                outline: 'none',
                resize: 'none',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
              }}
            />
          </div>
        </div>

        {/* Footer actions */}
        <div style={{
          display: 'flex',
          padding: '16px 20px',
          justifyContent: 'flex-end',
          borderTop: '1px solid #f0f0f0',
          gap: '12px',
          background: '#fff',
        }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '12px 20px',
              borderRadius: '12px',
              border: '1.5px solid #ddd',
              background: '#fff',
              color: '#555',
              fontSize: '14px',
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || !description.trim() || !totalAmt || !splitOk}
            onClick={handleSave}
            style={{
              padding: '12px 24px',
              borderRadius: '12px',
              border: 'none',
              background: loading || !description.trim() || !totalAmt || !splitOk
                ? '#ccc'
                : 'linear-gradient(135deg, #6C63FF 0%, #3B82F6 100%)',
              color: '#FFFFFF',
              fontSize: '14px',
              fontWeight: 700,
              cursor: loading || !description.trim() || !totalAmt || !splitOk ? 'not-allowed' : 'pointer',
              fontFamily: 'inherit',
              boxShadow: '0 4px 14px rgba(108,99,255,0.3)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            {loading ? <Spinner size={16} color="#fff" /> : null}
            <span>{loading ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
