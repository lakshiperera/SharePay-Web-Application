// src/components/expenses/AddExpense.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { addExpense, SPLIT_TYPES } from '../../services/expenseService';
import { getUserGroups } from '../../services/groupService';
import { CATEGORIES } from '../../utils/balanceCalculator';
import { Input, Card, Avatar, PageHeader } from '../common/UI';
import { UserSearch } from '../common/UserSearch';

export const AddExpense = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { currentUser, userProfile, currencySymbol, formatCurrency } = useAuth();

  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(params.get('groupId') || '');

  // Form state
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('food');
  const [paidBy, setPaidBy] = useState(currentUser?.uid);
  const [splitType, setSplitType] = useState(SPLIT_TYPES.EQUAL);
  const [participants, setParticipants] = useState([]);

  useEffect(() => {
    const load = async () => {
      const gs = await getUserGroups(currentUser.uid);
      setGroups(gs);
    };
    if (currentUser) load();
  }, [currentUser]);

  // Set participants when group changes
  useEffect(() => {
    if (selectedGroup) {
      const group = groups.find(g => g.id === selectedGroup);
      if (group) {
        import('../../services/userService').then(({ getUsersByIds }) => {
          getUsersByIds(group.memberIds).then(members => {
            setParticipants(members.map(m => ({ uid: m.id, name: m.name, color: m.avatarColor, amount: '', percentage: '' })));
          });
        });
      }
    } else {
      setParticipants([{
        uid: currentUser.uid, name: userProfile?.name || 'You',
        color: userProfile?.avatarColor, amount: '', percentage: '',
      }]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGroup, groups]);

  const addParticipant = (user) => {
    if (participants.find(p => p.uid === user.id)) {
      toast('Already added');
      return;
    }
    setParticipants(prev => [...prev, {
      uid: user.id, name: user.name, color: user.avatarColor, amount: '', percentage: '',
    }]);
  };

  const removeParticipant = (uid) => {
    if (uid === currentUser.uid) return;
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

  const handleSubmit = async () => {
    if (!description.trim()) return toast.error('Description required');
    if (!amount || parseFloat(amount) <= 0) return toast.error('Valid amount required');
    if (participants.length < 2) return toast.error('Add at least 2 participants');
    if (!validateSplit()) return;

    setLoading(true);
    try {
      await addExpense({
        description: description.trim(),
        amount: parseFloat(amount),
        paidBy,
        splitType,
        participants,
        groupId: selectedGroup || null,
        category,
        date: new Date().toISOString(),
        currentUserUid: currentUser.uid,
        createdBy: currentUser.uid, 
      });
      toast.success('Expense added!');
      navigate(selectedGroup ? `/groups/${selectedGroup}` : '/dashboard');
    } catch (err) {
      toast.error('Failed to add expense');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ paddingBottom: '32px' }}>
      <PageHeader title="Add Expense" onBack={() => navigate(-1)} />

      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '20px' }}>

        {/* Description */}
        <Input label="What was it for?" placeholder="e.g. Dinner at KFC" value={description}
          onChange={e => setDescription(e.target.value)} />

        {/* Amount */}
        <Input label="Total Amount" type="number" placeholder="0.00" prefix={currencySymbol}
          value={amount} onChange={e => setAmount(e.target.value)} />

        {/* Category */}
        <div>
          <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)', display: 'block', marginBottom: '8px' }}>
            Category
          </label>
          <div style={{ position: 'relative' }}>
            <span style={{
              position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)',
              fontSize: '20px', pointerEvents: 'none', lineHeight: 1,
            }}>
              {CATEGORIES.find(c => c.value === category)?.emoji || '📦'}
            </span>
            <select
              value={category}
              onChange={e => setCategory(e.target.value)}
              style={{
                width: '100%', height: '52px',
                paddingLeft: '44px', paddingRight: '36px',
                background: 'var(--bg-card2)', border: '1px solid var(--border)',
                borderRadius: '12px', color: 'var(--text)',
                fontSize: '15px', fontFamily: 'inherit', cursor: 'pointer',
                appearance: 'none', outline: 'none',
              }}
            >
              {CATEGORIES.map(c => (
                <option key={c.value} value={c.value}>{c.emoji} {c.label}</option>
              ))}
            </select>
            <span style={{
              position: 'absolute', right: '14px', top: '50%', transform: 'translateY(-50%)',
              color: 'var(--text-muted)', pointerEvents: 'none', fontSize: '12px',
            }}>▼</span>
          </div>
        </div>

        {/* Group (optional) */}
        <div>
          <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)', display: 'block', marginBottom: '8px' }}>
            Group (optional)
          </label>
          <select value={selectedGroup} onChange={e => setSelectedGroup(e.target.value)}
            style={{
              width: '100%', padding: '13px', background: 'var(--bg-card2)',
              border: '1px solid var(--border)', borderRadius: '12px', color: 'var(--text)',
              fontSize: '15px',
            }}>
            <option value="">No group (personal split)</option>
            {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>

        {/* Participants */}
        <div>
          <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)', display: 'block', marginBottom: '8px' }}>
            Participants ({participants.length})
          </label>

          {/* Current participants */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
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
                        {formatCurrency(parseFloat(getEqualShare()) || 0)}
                      </p>
                    )}
                  </div>
                  {splitType === SPLIT_TYPES.EXACT && (
                    <input type="number" placeholder="0.00" value={p.amount}
                      onChange={e => updateParticipant(p.uid, 'amount', e.target.value)}
                      style={{
                        width: '90px', padding: '8px', background: 'var(--bg)',
                        border: '1px solid var(--border)', borderRadius: '8px',
                        color: 'var(--text)', textAlign: 'right', fontSize: '14px',
                      }} />
                  )}
                  {splitType === SPLIT_TYPES.PERCENTAGE && (
                    <input type="number" placeholder="0" value={p.percentage}
                      onChange={e => updateParticipant(p.uid, 'percentage', e.target.value)}
                      style={{
                        width: '70px', padding: '8px', background: 'var(--bg)',
                        border: '1px solid var(--border)', borderRadius: '8px',
                        color: 'var(--text)', textAlign: 'right', fontSize: '14px',
                      }} />
                  )}
                  {p.uid !== currentUser.uid && (
                    <button onClick={() => removeParticipant(p.uid)}
                      style={{ color: 'var(--danger)', background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px' }}>
                      ×
                    </button>
                  )}
                </div>
              </Card>
            ))}
          </div>

          {!selectedGroup && (
            <UserSearch
              label="Add participants"
              placeholder="Search by name, email or phone"
              selectedUsers={participants.map(p => ({
                id: p.uid,
                name: p.name,
                avatarColor: p.color,
              }))}
              excludeIds={participants.map(p => p.uid)}
              disabledRemoveIds={[currentUser.uid]}
              onSelectUser={addParticipant}
              onRemoveUser={removeParticipant}
            />
          )}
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
              <button key={v} onClick={() => setSplitType(v)}
                style={{
                  flex: 1, padding: '10px', borderRadius: '10px', fontSize: '13px', fontWeight: 600,
                  cursor: 'pointer', transition: 'all 0.2s',
                  background: splitType === v ? 'var(--primary)22' : 'var(--bg-card2)',
                  color: splitType === v ? 'var(--primary)' : 'var(--text-muted)',
                  border: `1px solid ${splitType === v ? 'var(--primary)' : 'var(--border)'}`,
                }}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Paid by */}
        <div>
          <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)', display: 'block', marginBottom: '8px' }}>
            Paid by
          </label>
          <select value={paidBy} onChange={e => setPaidBy(e.target.value)}
            style={{
              width: '100%', padding: '13px', background: 'var(--bg-card2)',
              border: '1px solid var(--border)', borderRadius: '12px',
              color: 'var(--text)', fontSize: '15px',
            }}>
            {participants.map(p => (
              <option key={p.uid} value={p.uid}>
                {p.uid === currentUser.uid ? 'You' : p.name}
              </option>
            ))}
          </select>
        </div>

        <div style={{ position: 'sticky', bottom: 0, left: 0, right: 0, padding: '16px 0 24px', background: 'linear-gradient(180deg, rgba(247,249,252,0.0), var(--bg))', marginTop: '16px' }}>
          <button
            onClick={handleSubmit}
            disabled={loading}
            style={{
              width: '100%',
              height: '54px',
              background: loading ? 'var(--text-muted)' : 'linear-gradient(135deg, #4CAF50, #43A047)',
              color: '#FFFFFF',
              borderRadius: 'var(--radius-md)',
              fontSize: '16px',
              fontWeight: 700,
              border: 'none',
              boxShadow: '0 4px 16px rgba(76,175,80,0.35)',
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              transition: 'all 0.2s ease',
              opacity: loading ? 0.7 : 1,
            }}
            onMouseEnter={(e) => {
              if (!loading) {
                e.target.style.transform = 'translateY(-1px)';
                e.target.style.boxShadow = '0 6px 20px rgba(76,175,80,0.4)';
              }
            }}
            onMouseLeave={(e) => {
              if (!loading) {
                e.target.style.transform = 'translateY(0)';
                e.target.style.boxShadow = '0 4px 16px rgba(76,175,80,0.35)';
              }
            }}
          >
            {loading ? (
              <span style={{ fontSize: '18px' }}>⟳</span>
            ) : (
              <Plus size={18} />
            )}
            <span>{loading ? 'Adding...' : 'Add Expense'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
