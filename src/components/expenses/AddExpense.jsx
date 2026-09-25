// src/components/expenses/AddExpense.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { addExpense, SPLIT_TYPES } from '../../services/expenseService';
import { getUserGroups } from '../../services/groupService';
import { CATEGORIES } from '../../utils/balanceCalculator';
import { Avatar, PageHeader, Spinner } from '../common/UI';
import { UserSearch } from '../common/UserSearch';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../services/firebase';

// ─── Utilities ────────────────────────────────────────────────────────────────
const todayStr = () => new Date().toISOString().slice(0, 10);

const fmtDateDisplay = (iso) => {
  const d = new Date(iso + 'T00:00:00');
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  if (iso === todayIso) return `Today, ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (iso === yesterday.toISOString().slice(0, 10))
    return `Yesterday, ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

const splitLabel = (type) => {
  if (type === SPLIT_TYPES.EQUAL) return 'equally';
  if (type === SPLIT_TYPES.EXACT) return 'by exact amount';
  if (type === SPLIT_TYPES.PERCENTAGE) return 'by percentage';
  return type;
};

// ─── Bottom Sheet ─────────────────────────────────────────────────────────────
const BottomSheet = ({ open, onClose, title, children, maxHeight = '85vh' }) => {
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 2000,
        background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'flex-end',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%', maxHeight,
          background: '#fff', borderRadius: '24px 24px 0 0',
          overflowY: 'auto', paddingBottom: '32px',
          boxShadow: '0 -8px 40px rgba(0,0,0,0.18)',
          animation: 'fadeUp 0.22s ease',
        }}
      >
        <div style={{ width: 40, height: 4, background: '#e0e0e0', borderRadius: 2, margin: '12px auto 0' }} />
        {title && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '16px 20px 12px', borderBottom: '1px solid #f0f0f0',
          }}>
            <span style={{ fontWeight: 800, fontSize: '17px', color: '#111' }}>{title}</span>
            <button onClick={onClose} style={{
              background: '#f5f5f5', border: 'none', borderRadius: '50%',
              width: 30, height: 30, cursor: 'pointer', fontSize: '16px', color: '#888',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>×</button>
          </div>
        )}
        <div style={{ padding: '16px 20px 0' }}>{children}</div>
      </div>
    </div>
  );
};

// ─── Removable member chip (avatar + name + × only) ──────────────────────────
const MemberChip = ({ participant, onRemove, isMe, assignedAmount }) => (
  <div style={{
    display: 'inline-flex', alignItems: 'center', gap: '6px',
    padding: '4px 10px 4px 6px', borderRadius: '20px',
    background: '#f5f5f7', border: '1px solid #e8e8e8',
    fontSize: '13px', fontWeight: 600, color: '#222',
  }}>
    {assignedAmount && (
      <span style={{
        fontSize: '11px',
        fontWeight: 700,
        color: '#6C63FF',
        background: '#6C63FF14',
        padding: '2px 6px',
        borderRadius: '8px',
      }}>
        {assignedAmount}
      </span>
    )}
    <Avatar name={participant.name} color={participant.color} size={22} />
    <span>{isMe ? 'You' : participant.name}</span>
    {!isMe && onRemove && (
      <button
        onClick={() => onRemove(participant.uid)}
        style={{
          background: 'none', border: 'none', cursor: 'pointer',
          color: '#aaa', fontSize: '15px', lineHeight: 1,
          padding: '0 0 0 2px', display: 'flex', alignItems: 'center',
        }}
      >×</button>
    )}
  </div>
);

// ─── Main Component ───────────────────────────────────────────────────────────
export const AddExpense = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isMobile = useIsMobile();
  const { currentUser, userProfile, currencySymbol, formatCurrency } = useAuth();

  const [loading, setLoading] = useState(false);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [category, setCategory] = useState('food');
  const [notes, setNotes] = useState('');
  const [paidBy, setPaidBy] = useState(currentUser?.uid || '');
  const [splitType, setSplitType] = useState(SPLIT_TYPES.EQUAL);
  const [participants, setParticipants] = useState([]);
  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(params.get('groupId') || '');
  const friendIdParam = params.get('friendId');

  const [sheetCategory, setSheetCategory] = useState(false);
  const [sheetGroup, setSheetGroup] = useState(false);
  const [sheetSplit, setSheetSplit] = useState(false);

  useEffect(() => {
    if (currentUser?.uid && !paidBy) {
      setPaidBy(currentUser.uid);
    }
  }, [currentUser, paidBy]);

  useEffect(() => {
    if (!currentUser) return;
    getUserGroups(currentUser.uid).then(async (userGroups) => {
      try {
        const groupsWithTotals = await Promise.all(userGroups.map(async (g) => {
          if (typeof g.totalExpenses === 'number' && g.totalExpenses > 0) {
            return g;
          }
          const expQuery = query(
            collection(db, 'expenses'),
            where('groupId', '==', g.id),
            where('isDeleted', '==', false)
          );
          const snap = await getDocs(expQuery);
          const total = snap.docs.reduce((sum, d) => sum + (parseFloat(d.data().amount) || 0), 0);
          return { ...g, totalExpenses: total };
        }));
        groupsWithTotals.sort((a, b) => (b.totalExpenses || 0) - (a.totalExpenses || 0));
        setGroups(groupsWithTotals);
      } catch (err) {
        userGroups.sort((a, b) => (b.totalExpenses || 0) - (a.totalExpenses || 0));
        setGroups(userGroups);
      }
    });
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;

    if (selectedGroup) {
      const group = groups.find(g => g.id === selectedGroup);
      if (group) {
        import('../../services/userService').then(({ getUsersByIds }) => {
          getUsersByIds(group.memberIds).then(members => {
            setParticipants(members.map(m => ({
              uid: m.id, name: m.name, color: m.avatarColor, amount: '', percentage: '',
            })));
          });
        });
      }
    } else if (friendIdParam) {
      import('../../services/userService').then(({ getUserById }) => {
        getUserById(friendIdParam).then(friend => {
          if (friend) {
            setParticipants([
              {
                uid: currentUser.uid,
                name: userProfile?.name || 'You',
                color: userProfile?.avatarColor,
                amount: '', percentage: '',
              },
              {
                uid: friend.id,
                name: friend.name,
                color: friend.avatarColor,
                amount: '', percentage: '',
              }
            ]);
          } else {
            setParticipants([{
              uid: currentUser.uid,
              name: userProfile?.name || 'You',
              color: userProfile?.avatarColor,
              amount: '', percentage: '',
            }]);
          }
        });
      });
    } else {
      setParticipants([{
        uid: currentUser.uid,
        name: userProfile?.name || 'You',
        color: userProfile?.avatarColor,
        amount: '', percentage: '',
      }]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGroup, groups, friendIdParam, currentUser, userProfile]);

  const addParticipant = (user) => {
    if (participants.find(p => p.uid === user.id)) { toast('Already added'); return; }
    setParticipants(prev => [...prev, {
      uid: user.id, name: user.name, color: user.avatarColor, amount: '', percentage: '',
    }]);
  };
  const removeParticipant = (uid) => {
    if (uid === currentUser.uid) return;
    setParticipants(prev => prev.filter(p => p.uid !== uid));
  };
  const updateParticipant = (uid, key, val) =>
    setParticipants(prev => prev.map(p => p.uid === uid ? { ...p, [key]: val } : p));

  const totalAmt = parseFloat(amount) || 0;

  const equalShare = useMemo(() => {
    if (!totalAmt || !participants.length) return 0;
    return totalAmt / participants.length;
  }, [totalAmt, participants.length]);

  const exactTotal = useMemo(() =>
    participants.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0), [participants]);

  const pctTotal = useMemo(() =>
    participants.reduce((s, p) => s + (parseFloat(p.percentage) || 0), 0), [participants]);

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

  const getAssignedAmountStr = (p) => {
    if (!totalAmt || totalAmt <= 0) return null;
    if (splitType === SPLIT_TYPES.EQUAL) {
      return formatCurrency(equalShare);
    }
    if (splitType === SPLIT_TYPES.EXACT) {
      const amt = parseFloat(p.amount) || 0;
      return amt > 0 ? formatCurrency(amt) : null;
    }
    if (splitType === SPLIT_TYPES.PERCENTAGE) {
      const pct = parseFloat(p.percentage) || 0;
      return pct > 0 ? formatCurrency((totalAmt * pct) / 100) : null;
    }
    return null;
  };

  const suggestCategory = (desc) => {
    const d = desc.toLowerCase();
    if (/uber|taxi|grab|bus|train|fuel|petrol|ola/.test(d)) return 'transport';
    if (/kfc|pizza|burger|dinner|lunch|coffee|caf|sushi|restaurant|food/.test(d)) return 'food';
    if (/rent|house|flat|apartment/.test(d)) return 'rent';
    if (/movie|netflix|spotify|game|cinema|concert/.test(d)) return 'entertainment';
    if (/flight|hotel|airbnb|trip|travel/.test(d)) return 'travel';
    if (/birthday|bday/.test(d)) return 'birthday';
    if (/party/.test(d)) return 'party';
    return null;
  };

  const handleDescChange = (val) => {
    setDescription(val);
    const s = suggestCategory(val);
    if (s) setCategory(s);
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

  const handleSubmit = async () => {
    if (!description.trim()) return toast.error('Enter a description');
    if (!totalAmt || totalAmt <= 0) return toast.error('Enter a valid amount');
    if (participants.length < 2) return toast.error('Add at least one other person to split with (tap "With")');
    if (!validateSplit()) return;
    setLoading(true);
    try {
      await addExpense({
        description: description.trim(),
        amount: totalAmt,
        paidBy: paidBy || currentUser.uid,
        splitType,
        participants,
        groupId: selectedGroup || null,
        category,
        date: new Date(date).toISOString(),
        notes: notes.trim(),
        createdBy: currentUser.uid,
        currentUserUid: currentUser.uid,
      });
      toast.success('Expense added!');
      navigate(selectedGroup ? `/groups/${selectedGroup}` : '/dashboard');
    } catch (err) {
      toast.error('Failed to add expense: ' + (err.message || 'Unknown error'));
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const canSubmit = description.trim() && totalAmt > 0 && participants.length >= 2 && splitOk;
  const currentCat = CATEGORIES.find(c => c.value === category);
  const displayPaidBy = paidBy === currentUser.uid ? 'You' : (participants.find(p => p.uid === paidBy)?.name || 'You');
  const selectedGroupObj = groups.find(g => g.id === selectedGroup);

  // ── Shared styles ──
  const card = {
    background: '#fff', borderRadius: '16px', border: '1px solid #eee',
    marginBottom: '10px', overflow: 'hidden',
  };
  const rowTap = {
    width: '100%', background: 'none', border: 'none', cursor: 'pointer',
    fontFamily: 'var(--font)', textAlign: 'left', padding: 0,
    display: 'flex', alignItems: 'center',
  };
  const fieldLabel12 = {
    fontSize: '11px', fontWeight: 700, color: '#999',
    textTransform: 'uppercase', letterSpacing: '0.05em',
    marginBottom: '10px', display: 'block',
  };

  // ─────────────────────────── RENDER ──────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: '#f7f8fa' }}>
      <PageHeader title="Add Expense" onBack={() => navigate(-1)} />

      <div style={{ flex: 1, padding: `16px 14px ${isMobile ? '24px' : '120px'}`, display: 'flex', flexDirection: 'column' }}>

        {/* ── 1. WITH WHOM ── */}
        <div style={card}>
          <div style={{ padding: '16px' }}>
            <span style={fieldLabel12}>With whom</span>

            {/* Existing Groups List or No Group */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              overflowX: 'auto',
              flexWrap: 'nowrap',
              marginBottom: '12px',
              paddingBottom: '4px',
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
            }}>
              <button
                type="button"
                onClick={() => setSelectedGroup('')}
                style={{
                  padding: '7px 16px', borderRadius: '20px', fontSize: '13px', fontWeight: 600,
                  border: `2px solid ${!selectedGroup ? '#6C63FF' : '#ddd'}`,
                  background: !selectedGroup ? '#6C63FF12' : '#fafafa',
                  color: !selectedGroup ? '#6C63FF' : '#888',
                  cursor: 'pointer', fontFamily: 'var(--font)',
                  whiteSpace: 'nowrap', flexShrink: 0,
                }}
              >
                No group
              </button>
              {groups.map(g => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroup(g.id)}
                  style={{
                    padding: '7px 16px', borderRadius: '20px', fontSize: '13px', fontWeight: 600,
                    border: `2px solid ${selectedGroup === g.id ? '#6C63FF' : '#ddd'}`,
                    background: selectedGroup === g.id ? '#6C63FF12' : '#fafafa',
                    color: selectedGroup === g.id ? '#6C63FF' : '#333',
                    cursor: 'pointer', fontFamily: 'var(--font)',
                    whiteSpace: 'nowrap', flexShrink: 0,
                  }}
                >
                  {g.name}
                </button>
              ))}
            </div>

            {/* "No group" reveals search input */}
            {!selectedGroup && (
              <div style={{ marginTop: '4px' }}>
                <UserSearch
                  label=""
                  placeholder="Search by name, email or phone"
                  selectedUsers={[]}
                  excludeIds={participants.map(p => p.uid)}
                  disabledRemoveIds={[currentUser?.uid]}
                  onSelectUser={addParticipant}
                  onRemoveUser={removeParticipant}
                />
              </div>
            )}

            {/* Member chips — removable, 1 line horizontal scroll */}
            {participants.length > 0 && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                overflowX: 'auto',
                flexWrap: 'nowrap',
                marginTop: '12px',
                paddingBottom: '2px',
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
              }}>
                {participants.map(p => (
                  <MemberChip
                    key={p.uid}
                    participant={p}
                    isMe={p.uid === currentUser?.uid}
                    assignedAmount={splitType === SPLIT_TYPES.EQUAL ? getAssignedAmountStr(p) : null}
                    onRemove={!selectedGroup && p.uid !== currentUser?.uid ? removeParticipant : null}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── 2. DESCRIPTION & AMOUNT ── */}
        <div style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px' }}>
            <button
              onClick={() => setSheetCategory(true)}
              title="Tap to change category"
              style={{
                flexShrink: 0, width: 46, height: 46,
                borderRadius: '12px',
                border: '2px dashed #c8c8d0',
                background: '#f5f5f7',
                cursor: 'pointer', fontSize: '24px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'border-color 0.15s',
                position: 'relative',
              }}
            >
              {currentCat?.emoji || '📦'}
            </button>

            <input
              autoFocus
              type="text"
              placeholder="What's this expense for?"
              value={description}
              onChange={e => handleDescChange(e.target.value)}
              style={{
                flex: 1, border: 'none', outline: 'none',
                fontSize: '18px', fontWeight: 700, background: 'transparent',
                color: '#111', fontFamily: 'var(--font)', caretColor: '#6C63FF',
              }}
            />
          </div>

          <div style={{ height: '1px', background: '#f0f0f0', margin: '0 16px' }} />

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '14px 16px' }}>
            <span style={{ fontSize: '22px', fontWeight: 800, color: '#bbb', flexShrink: 0 }}>
              {currencySymbol}
            </span>
            <input
              type="number"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              style={{
                flex: 1, border: 'none', outline: 'none',
                fontSize: '38px', fontWeight: 800, background: 'transparent',
                color: totalAmt > 0 ? '#111' : '#ccc',
                fontFamily: 'var(--font)', minWidth: 0,
              }}
            />
          </div>
        </div>

        {/* ── 3. PAID BY & SPLIT METHOD (1 LINE) ── */}
        <div style={card}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            padding: '16px 16px 12px',
            fontSize: '15px',
            color: '#555',
            fontWeight: 600,
          }}>
            <span>Paid by</span>
            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <select
                value={paidBy}
                onChange={e => setPaidBy(e.target.value)}
                style={{
                  padding: '6px 28px 6px 12px',
                  borderRadius: '20px',
                  border: '1.5px solid #6C63FF',
                  background: '#6C63FF10',
                  color: '#6C63FF',
                  fontSize: '12px',
                  fontWeight: 700,
                  fontFamily: 'var(--font)',
                  outline: 'none',
                  cursor: 'pointer',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  MozAppearance: 'none',
                }}
              >
                {participants.map(p => (
                  <option key={p.uid} value={p.uid} style={{ color: '#111', background: '#fff' }}>
                    {p.uid === currentUser?.uid ? 'You' : p.name}
                  </option>
                ))}
              </select>
              <span style={{
                position: 'absolute', right: '10px', pointerEvents: 'none',
                fontSize: '10px', color: '#6C63FF', fontWeight: 800,
              }}>▼</span>
            </div>

            <span>and split</span>

            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <select
                value={splitType}
                onChange={e => setSplitType(e.target.value)}
                style={{
                  padding: '6px 28px 6px 12px',
                  borderRadius: '20px',
                  border: '1.5px solid #6C63FF',
                  background: '#6C63FF10',
                  color: '#6C63FF',
                  fontSize: '12px',
                  fontWeight: 700,
                  fontFamily: 'var(--font)',
                  outline: 'none',
                  cursor: 'pointer',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  MozAppearance: 'none',
                }}
              >
                <option value={SPLIT_TYPES.EQUAL} style={{ color: '#111', background: '#fff' }}>equally</option>
                <option value={SPLIT_TYPES.EXACT} style={{ color: '#111', background: '#fff' }}>exact amounts</option>
                <option value={SPLIT_TYPES.PERCENTAGE} style={{ color: '#111', background: '#fff' }}>percentages</option>
              </select>
              <span style={{
                position: 'absolute', right: '10px', pointerEvents: 'none',
                fontSize: '10px', color: '#6C63FF', fontWeight: 800,
              }}>▼</span>
            </div>
          </div>

          {/* If exact or percentage, reveal per person input UI */}
          {splitType !== SPLIT_TYPES.EQUAL && (
            <div style={{ padding: '0 16px 16px', borderTop: '1px solid #f0f0f0', paddingTop: '14px' }}>
              <span style={fieldLabel12}>Per person</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {participants.map(p => (
                  <div key={p.uid} style={{
                    display: 'flex', alignItems: 'center', gap: '10px',
                    padding: '10px 12px', borderRadius: '12px',
                    background: '#f7f7f9', border: '1px solid #eee',
                  }}>
                    {getAssignedAmountStr(p) && (
                      <span style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        color: '#6C63FF',
                        background: '#6C63FF14',
                        padding: '3px 8px',
                        borderRadius: '8px',
                        whiteSpace: 'nowrap',
                      }}>
                        {getAssignedAmountStr(p)}
                      </span>
                    )}
                    <Avatar name={p.name} color={p.color} size={32} />
                    <span style={{ flex: 1, fontSize: '14px', fontWeight: 600, color: '#222' }}>
                      {p.uid === currentUser?.uid ? 'You' : p.name}
                    </span>
                    {splitType === SPLIT_TYPES.EXACT && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '13px', color: '#aaa' }}>{currencySymbol}</span>
                        <input
                          type="number" inputMode="decimal" placeholder="0.00"
                          value={p.amount}
                          onChange={e => updateParticipant(p.uid, 'amount', e.target.value)}
                          style={{
                            width: '88px', padding: '7px 10px', textAlign: 'right',
                            background: '#fff', border: '1.5px solid #ddd',
                            borderRadius: '8px', color: '#111', fontSize: '15px',
                            fontFamily: 'var(--font)', outline: 'none',
                          }}
                        />
                      </div>
                    )}
                    {splitType === SPLIT_TYPES.PERCENTAGE && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <input
                          type="number" inputMode="decimal" placeholder="0"
                          value={p.percentage}
                          onChange={e => updateParticipant(p.uid, 'percentage', e.target.value)}
                          style={{
                            width: '64px', padding: '7px 10px', textAlign: 'right',
                            background: '#fff', border: '1.5px solid #ddd',
                            borderRadius: '8px', color: '#111', fontSize: '15px',
                            fontFamily: 'var(--font)', outline: 'none',
                          }}
                        />
                        <span style={{ fontSize: '13px', color: '#aaa' }}>%</span>
                        {totalAmt > 0 && p.percentage && (
                          <span style={{ fontSize: '12px', color: '#6C63FF', minWidth: '52px', textAlign: 'right', fontWeight: 600 }}>
                            {formatCurrency((totalAmt * parseFloat(p.percentage || 0)) / 100)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Balance meter */}
              {totalAmt > 0 && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '10px',
                  padding: '10px 12px', borderRadius: '10px', marginTop: '10px',
                  background: splitOk ? '#2ECC7114' : '#FF4D4F14',
                  border: `1px solid ${splitOk ? '#2ECC71' : '#FF4D4F'}`,
                }}>
                  <span style={{ fontSize: '13px', fontWeight: 600, flex: 1, color: splitOk ? '#2ECC71' : '#FF4D4F' }}>
                    {splitType === SPLIT_TYPES.EXACT
                      ? (splitOk ? '✓ Splits balance!' : `Remaining: ${formatCurrency(Math.abs(exactRemaining))} ${exactRemaining > 0 ? 'unallocated' : 'over'}`)
                      : (splitOk ? '✓ 100% allocated!' : `Remaining: ${Math.abs(pctRemaining).toFixed(1)}% ${pctRemaining > 0 ? 'unallocated' : 'over'}`)}
                  </span>
                  {!splitOk && participants.length > 1 && (
                    <button type="button" onClick={fillRemainder} style={{
                      fontSize: '12px', fontWeight: 700, color: '#6C63FF',
                      background: '#6C63FF15', border: 'none', borderRadius: '8px',
                      padding: '4px 10px', cursor: 'pointer', fontFamily: 'var(--font)',
                    }}>
                      Auto-fill last
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── 4. DATE ── */}
        <div style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '14px 16px' }}>
            <span style={{ fontSize: '18px', flexShrink: 0 }}>📅</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#999', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '2px' }}>Date</div>
              {!showDatePicker ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 600, color: '#111' }}>{fmtDateDisplay(date)}</span>
                  <button
                    type="button"
                    onClick={() => setShowDatePicker(true)}
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer',
                      fontSize: '13px', fontWeight: 700, color: '#6C63FF',
                      padding: 0, fontFamily: 'var(--font)',
                    }}
                  >
                    Change
                  </button>
                </div>
              ) : (
                <input
                  type="date" value={date} autoFocus max={todayStr()}
                  onChange={e => { setDate(e.target.value); setShowDatePicker(false); }}
                  onBlur={() => setShowDatePicker(false)}
                  style={{
                    border: 'none', outline: 'none', background: 'transparent',
                    fontSize: '14px', fontWeight: 600, color: '#6C63FF',
                    fontFamily: 'var(--font)', cursor: 'pointer',
                  }}
                />
              )}
            </div>
          </div>
        </div>
        {/* ── 5. SUBMIT BUTTON (mobile: inline below date; desktop: sticky) ── */}
        {isMobile && (
          <button
            onClick={handleSubmit}
            disabled={loading}
            style={{
              alignSelf: 'flex-start',
              marginTop: '8px',
              height: '44px',
              padding: '0 24px',
              background: canSubmit && !loading
                ? 'linear-gradient(135deg, #6C63FF 0%, #3B82F6 50%, #8B5CF6 100%)'
                : 'linear-gradient(135deg, #A5B4FC 0%, #93C5FD 50%, #C4B5FD 100%)',
              color: '#fff',
              border: 'none',
              borderRadius: '12px',
              fontSize: '14px', fontWeight: 700, fontFamily: 'var(--font)',
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: canSubmit && !loading
                ? '0 4px 16px rgba(108,99,255,0.35)'
                : '0 2px 8px rgba(108,99,255,0.2)',
              display: 'inline-flex', alignItems: 'center', gap: '8px',
              transition: 'all 0.2s ease',
            }}
          >
            {loading
              ? <><Spinner size={16} color="#fff" /><span>Adding…</span></>
              : <><span style={{ fontSize: '18px', lineHeight: 1, fontWeight: 900 }}>+</span><span>Add Expense</span></>
            }
          </button>
        )}

      </div>

      {/* ── Sticky submit (desktop only) ── */}
      {!isMobile && (
        <div style={{
          position: 'fixed', bottom: 0,
          left: 'var(--sidebar-width)',
          right: 0,
          padding: '10px 14px 28px',
          background: 'linear-gradient(180deg, transparent 0%, #f7f8fa 30%)',
          pointerEvents: 'none',
          display: 'flex',
          justifyContent: 'center',
          zIndex: 50,
        }}>
          <div style={{ width: '100%', maxWidth: 'var(--content-max-width)', pointerEvents: 'all' }}>
            <button
              onClick={handleSubmit}
              disabled={loading}
              style={{
                width: '100%', height: '54px',
                background: canSubmit && !loading
                  ? 'linear-gradient(135deg, #6C63FF 0%, #3B82F6 50%, #8B5CF6 100%)'
                  : 'linear-gradient(135deg, #A5B4FC 0%, #93C5FD 50%, #C4B5FD 100%)',
                color: '#fff',
                border: 'none',
                borderRadius: '14px',
                fontSize: '16px', fontWeight: 700, fontFamily: 'var(--font)',
                cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: canSubmit && !loading
                  ? '0 6px 24px rgba(108,99,255,0.35)'
                  : '0 4px 14px rgba(108,99,255,0.2)',
                transition: 'all 0.2s ease',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px',
                letterSpacing: '0.01em',
              }}
            >
              {loading
                ? <><Spinner size={18} color="#fff" /><span>Adding…</span></>
                : <>
                    <span style={{
                      width: 26, height: 26, borderRadius: '6px',
                      background: 'rgba(255,255,255,0.25)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '18px', fontWeight: 900, lineHeight: 1,
                    }}>+</span>
                    <span>Add Expense</span>
                  </>
              }
            </button>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════
          SHEET — Category grid
      ══════════════════════════════════════════════ */}
      <BottomSheet open={sheetCategory} onClose={() => setSheetCategory(false)} title="Category">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', paddingBottom: '8px' }}>
          {CATEGORIES.map(c => {
            const active = category === c.value;
            return (
              <button
                key={c.value}
                onClick={() => { setCategory(c.value); setSheetCategory(false); }}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  gap: '5px', padding: '12px 4px', borderRadius: '14px',
                  border: `2px solid ${active ? '#6C63FF' : '#eee'}`,
                  background: active ? '#6C63FF14' : '#fafafa',
                  cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'var(--font)',
                }}
              >
                <span style={{ fontSize: '26px', lineHeight: 1 }}>{c.emoji}</span>
                <span style={{
                  fontSize: '10px', fontWeight: 700, textAlign: 'center',
                  color: active ? '#6C63FF' : '#999', lineHeight: 1.2,
                }}>{c.label}</span>
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
};
