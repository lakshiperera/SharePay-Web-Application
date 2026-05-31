// src/components/auth/ProfilePage.jsx
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { logOut } from '../../services/authService';
import { updateUserProfile } from '../../services/userService';
import { Avatar, Button, Input, Card, PageHeader } from '../common/UI';

export const ProfilePage = () => {
  const navigate = useNavigate();
  const { userProfile, refreshProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(userProfile?.name || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) return toast.error('Name required');
    setSaving(true);
    try {
      await updateUserProfile(userProfile.id, { name: name.trim() });
      await refreshProfile();
      setEditing(false);
      toast.success('Profile updated!');
    } catch {
      toast.error('Failed to update');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logOut();
    navigate('/auth');
  };

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader title="Profile" onBack={() => navigate(-1)} />
      <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>

        {/* Avatar */}
        <div style={{ textAlign: 'center', padding: '20px 0' }}>
          <Avatar name={userProfile?.name || 'U'} color={userProfile?.avatarColor} size={80}
            style={{ margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: '22px', fontWeight: 800 }}>{userProfile?.name}</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>
            {userProfile?.email || userProfile?.phone}
          </p>
        </div>

        <Card style={{ padding: '20px' }}>
          <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '16px' }}>
            ACCOUNT INFO
          </p>
          {editing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <Input label="Name" value={name} onChange={e => setName(e.target.value)} />
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button fullWidth variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
                <Button fullWidth loading={saving} onClick={handleSave}>Save</Button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Name</span>
                <span style={{ fontWeight: 600 }}>{userProfile?.name}</span>
              </div>
              {userProfile?.email && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Email</span>
                  <span style={{ fontWeight: 600 }}>{userProfile?.email}</span>
                </div>
              )}
              {userProfile?.phone && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Phone</span>
                  <span style={{ fontWeight: 600 }}>{userProfile?.phone}</span>
                </div>
              )}
              <Button variant="ghost" onClick={() => setEditing(true)}>Edit Profile</Button>
            </div>
          )}
        </Card>

        <Button fullWidth variant="danger" onClick={handleLogout}>
          🚪 Sign Out
        </Button>
      </div>
    </div>
  );
};
