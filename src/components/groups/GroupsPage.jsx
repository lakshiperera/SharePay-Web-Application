// src/components/groups/GroupsPage.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { getUserGroups, createGroup } from '../../services/groupService';
import { createGroupInvite } from '../../services/inviteService';
import { CATEGORIES, colorFromCategory, formatCurrency } from '../../utils/balanceCalculator';
import { Card, Button, Input, Modal, EmptyState, Spinner, PageHeader } from '../common/UI';
import { UserSearch } from '../common/UserSearch';
import { InviteLinkModal } from './InviteLinkModal';
import { Plus, BarChart3 } from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../services/firebase';

export const GroupsPage = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isMobile = useIsMobile();
  const [groups, setGroups] = useState([]);
  const [groupTotals, setGroupTotals] = useState({});
  const [weeklyTotals, setWeeklyTotals] = useState({});
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  // Create form
  const [form, setForm] = useState({ name: '', type: 'friends' });
  const [members, setMembers] = useState([]);
  const [creating, setCreating] = useState(false);

  // Invite modal
  const [showInvite, setShowInvite] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [newGroupName, setNewGroupName] = useState('');

  const getWeekStartDate = () => {
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const weekStart = new Date(now.setDate(diff));
    weekStart.setHours(0, 0, 0, 0);
    return weekStart;
  };

  const calculateGroupTotals = async (groupList) => {
    const startDate = getWeekStartDate();
    const weeklyResult = {};
    const totalResult = {};

    await Promise.all(groupList.map(async (group) => {
      try {
        const expQuery = query(
          collection(db, 'expenses'),
          where('groupId', '==', group.id),
          where('isDeleted', '==', false)
        );
        const snap = await getDocs(expQuery);
        let weekly = 0;
        let total = 0;

        snap.docs.forEach((docSnap) => {
          const exp = docSnap.data();
          const amt = Number(exp.amount) || 0;
          total += amt;
          const expenseDate = new Date(exp.date);
          expenseDate.setHours(0, 0, 0, 0);
          if (expenseDate >= startDate) {
            weekly += amt;
          }
        });

        weeklyResult[group.id] = weekly;
        totalResult[group.id] = total;
      } catch (err) {
        console.error('Error fetching group expenses for totals:', err);
        weeklyResult[group.id] = 0;
        totalResult[group.id] = group.totalExpenses || 0;
      }
    }));

    setWeeklyTotals(weeklyResult);
    setGroupTotals(totalResult);
    return totalResult;
  };

  const loadGroups = async () => {
    try {
      const gs = await getUserGroups(currentUser.uid);
      const totals = await calculateGroupTotals(gs);
      const sorted = [...gs].sort((a, b) => {
        const totalA = totals[a.id] ?? a.totalExpenses ?? 0;
        const totalB = totals[b.id] ?? b.totalExpenses ?? 0;
        return totalB - totalA;
      });
      setGroups(sorted);
    } catch (err) {
      console.error('Error loading groups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (currentUser) loadGroups(); }, [currentUser]);

  const sortedGroups = [...groups].sort((a, b) => {
    const totalA = groupTotals[a.id] ?? a.totalExpenses ?? 0;
    const totalB = groupTotals[b.id] ?? b.totalExpenses ?? 0;
    return totalB - totalA;
  });

  const addMember = (u) => {
    setMembers(prev => [...prev, u]);
  };

  const handleCreate = async () => {
    if (!form.name.trim()) return toast.error('Group name required');
    if (!currentUser?.uid) return toast.error('User not authenticated');
    setCreating(true);
    try {
      const id = await createGroup({
        name: form.name.trim(),
        description: '',
        type: form.type,
        avatarColor: colorFromCategory(form.type),
        memberIds: members.map(m => m.id),
        createdBy: currentUser.uid,
      });

      const link = await createGroupInvite(id, form.name.trim(), currentUser.uid);
      
      setNewGroupName(form.name.trim());
      setInviteLink(link);
      setShowInvite(true);
      
      setShowCreate(false);
      setForm({ name: '', type: 'friends' });
      setMembers([]);
      
      toast.success('Group created!');
      await loadGroups();
    } catch (err) {
      console.error('Group creation error:', err);
      toast.error('Failed to create group: ' + (err.message || 'Unknown error'));
    } finally {
      setCreating(false);
    }
  };

  const handleInviteDone = () => {
    setShowInvite(false);
    navigate('/groups');
  };

  return (
    <div style={{ paddingBottom: isMobile ? '100px' : '0px' }}>
      <PageHeader
        title="My Groups"
        right={
          <Button onClick={() => setShowCreate(true)} size="sm"><Plus size={16} /> New Group</Button>
        }
      />

      <div style={{ padding: '16px' }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
            <Spinner size={32} color="var(--primary)" />
          </div>
        ) : sortedGroups.length === 0 ? (
          <EmptyState emoji="👥" title="No groups yet"
            subtitle="Create a group to split bills with friends"
            action={<Button onClick={() => setShowCreate(true)}><Plus size={16} /> Create Group</Button>} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {sortedGroups.map(g => {
              const catInfo = CATEGORIES.find(c => c.value === g.type) || CATEGORIES.find(c => c.value === 'other');
              return (
                <Card key={g.id} onClick={() => navigate(`/groups/${g.id}`)} style={{ padding: 'var(--space-lg)', borderLeft: `3px solid ${catInfo.color}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-lg)' }}>
                    <div style={{
                      width: 48, height: 48, borderRadius: 'var(--radius-md)',
                      background: catInfo.color + '22',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px',
                    }}>
                      {catInfo.emoji}
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontWeight: 700, fontSize: '16px', color: 'var(--text)' }}>{g.name}</p>
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {g.memberIds.length} members · Weekly {formatCurrency(weeklyTotals[g.id] || 0)}
                      </p>
                    </div>
                    <button
                      type="button"
                      title="Group Summary"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/groups/${g.id}?tab=summary`);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '36px',
                        height: '36px',
                        borderRadius: '8px',
                        border: 'none',
                        background: 'var(--surface2)',
                        color: 'var(--primary)',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'var(--primary-light)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'var(--surface2)';
                      }}
                    >
                      <BarChart3 size={18} />
                    </button>
                    <span style={{ color: 'var(--text-muted)', fontSize: '20px' }}>›</span>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Group Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="New Group">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Input label="Group Name" placeholder="e.g. Weekend Trip" value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />

          {/* Category Dropdown */}
          <div>
            <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '8px' }}>
              Category
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{
                position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)',
                fontSize: '20px', pointerEvents: 'none', lineHeight: 1,
              }}>
                {CATEGORIES.find(c => c.value === form.type)?.emoji || '📦'}
              </span>
              <select
                value={form.type}
                onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                style={{
                  width: '100%', height: '52px',
                  paddingLeft: '44px', paddingRight: '16px',
                  background: 'var(--surface2)', border: '1.5px solid var(--border)',
                  borderRadius: 'var(--radius-md)', color: 'var(--text)',
                  fontSize: '15px', fontFamily: 'var(--font)', cursor: 'pointer',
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

          <div>
            <UserSearch
              label="Add Members"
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

      {/* Invite Link Modal */}
      {showInvite && (
        <InviteLinkModal
          groupName={newGroupName}
          inviteLink={inviteLink}
          onDone={handleInviteDone}
        />
      )}
    </div>
  );
};
