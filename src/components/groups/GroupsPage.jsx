// src/components/groups/GroupsPage.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { getUserGroups, createGroup } from '../../services/groupService';
import { GROUP_TYPES, GROUP_COLOURS, formatCurrency } from '../../utils/balanceCalculator';
import { Card, Avatar, Button, Input, Modal, EmptyState, Spinner, PageHeader } from '../common/UI';
import { UserSearch } from '../common/UserSearch';

export const GroupsPage = () => {
  const navigate = useNavigate();
  const { currentUser, userProfile } = useAuth();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  // Create form
  const [form, setForm] = useState({ name: '', description: '', type: 'other', avatarColor: GROUP_COLOURS[0] });
  const [members, setMembers] = useState([]);
  const [creating, setCreating] = useState(false);

  const loadGroups = async () => {
    try {
      const gs = await getUserGroups(currentUser.uid);
      setGroups(gs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (currentUser) loadGroups(); }, [currentUser]);

  const addMember = (u) => {
    setMembers(prev => [...prev, u]);
  };

  const handleCreate = async () => {
    if (!form.name.trim()) return toast.error('Group name required');
    if (!currentUser?.uid) return toast.error('User not authenticated');
    setCreating(true);
    try {
      // Creator (currentUser.uid) is automatically added to memberIds by createGroup service.
      // This ensures the creator will always be in memberIds, satisfying Firestore rules.
      const id = await createGroup({
        name: form.name.trim(),
        description: form.description,
        type: form.type,
        avatarColor: form.avatarColor,
        memberIds: members.map(m => m.id),  // Additional members to add (creator added by service)
        createdBy: currentUser.uid,  // Current user is the creator
      });
      toast.success('Group created!');
      setShowCreate(false);
      setForm({ name: '', description: '', type: 'other', avatarColor: GROUP_COLOURS[0] });
      setMembers([]);
      await loadGroups();
      navigate(`/groups/${id}`);
    } catch (err) {
      console.error('Group creation error:', err);
      toast.error('Failed to create group: ' + (err.message || 'Unknown error'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader
        title="Groups"
        right={
          <Button onClick={() => setShowCreate(true)} size="sm">+ New</Button>
        }
      />

      <div style={{ padding: '16px' }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
            <Spinner size={32} color="var(--primary)" />
          </div>
        ) : groups.length === 0 ? (
          <EmptyState emoji="👥" title="No groups yet"
            subtitle="Create a group to split bills with friends"
            action={<Button onClick={() => setShowCreate(true)}>Create Group</Button>} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {groups.map(g => {
              const typeInfo = GROUP_TYPES.find(t => t.value === g.type);
              return (
                <Card key={g.id} onClick={() => navigate(`/groups/${g.id}`)} style={{ padding: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div style={{
                      width: 48, height: 48, borderRadius: '14px',
                      background: 'var(--bg-card2)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px',
                    }}>
                      {typeInfo?.emoji || '👥'}
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontWeight: 700, fontSize: '16px' }}>{g.name}</p>
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {g.memberIds.length} members · Total {formatCurrency(g.totalExpenses || 0)}
                      </p>
                    </div>
                    <span style={{ color: 'var(--text-muted)', fontSize: '20px' }}>›</span>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Group Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Group">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Input label="Group Name" placeholder="e.g. Weekend Trip" value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />

          <div>
            <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)', display: 'block', marginBottom: '8px' }}>Type</label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {GROUP_TYPES.map(t => (
                <button key={t.value} onClick={() => setForm(f => ({ ...f, type: t.value }))}
                  style={{
                    padding: '8px 12px', borderRadius: '10px', fontSize: '13px', fontWeight: 600,
                    cursor: 'pointer',
                    background: form.type === t.value ? 'var(--primary)22' : 'var(--bg-card2)',
                    color: form.type === t.value ? 'var(--primary)' : 'var(--text-muted)',
                    border: `1px solid ${form.type === t.value ? 'var(--primary)' : 'var(--border)'}`,
                  }}>
                  {t.emoji} {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)', display: 'block', marginBottom: '12px' }}>Group Colour</label>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              {GROUP_COLOURS.map(colour => (
                <button
                  key={colour}
                  onClick={() => setForm(f => ({ ...f, avatarColor: colour }))}
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    background: colour,
                    border: form.avatarColor === colour ? '3px solid var(--text)' : '2px solid var(--border)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '14px',
                    color: 'white',
                    fontWeight: 700,
                  }}>
                  {form.avatarColor === colour && '✓'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <UserSearch
              label="Add Members "
              placeholder="Search members by name, email, or phone"
             
              selectedUsers={members}
              excludeIds={[currentUser.uid, ...members.map(m => m.id)]}
              onSelectUser={addMember}
              onRemoveUser={id => setMembers(prev => prev.filter(x => x.id !== id))}
            />
          </div>

          <Button fullWidth size="lg" loading={creating} onClick={handleCreate}>
            Create Group
          </Button>
        </div>
      </Modal>
    </div>
  );
};
