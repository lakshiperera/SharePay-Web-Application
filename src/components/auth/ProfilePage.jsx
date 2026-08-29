// src/components/auth/ProfilePage.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { updateUserProfile } from '../../services/userService';
import { Avatar, Button, Input, Card, PageHeader } from '../common/UI';
import { LogOut, Pencil } from 'lucide-react';

export const ProfilePage = () => {
  const navigate = useNavigate();
  const { currentUser, userProfile, refreshProfile, logOut } = useAuth();
  const isMobile = useIsMobile();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(userProfile?.name || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name || '');
      setPhone(userProfile.phone || '');
    }
  }, [userProfile]);

  const handleSave = async () => {
    if (!name.trim()) return toast.error('Name required');
    setSaving(true);
    try {
      await updateUserProfile(userProfile.uid, {
        name: name.trim(),
        phone: phone.trim(),
      });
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
    navigate('/');
  };

  return (
    <div style={{ paddingBottom: isMobile ? '100px' : '0px' }}>
      <PageHeader title="Profile" onBack={() => navigate(-1)} />
      <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>

        {/* Avatar and Info */}
        <div style={{ textAlign: 'center' }}>
          <Avatar name={userProfile?.name || 'U'} color={userProfile?.avatarColor} size={80}
            style={{ margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text)' }}>{userProfile?.name}</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
            {userProfile?.email || userProfile?.phone}
          </p>
        </div>

        <Card style={{ padding: 'var(--space-lg)' }}>
          <p style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Account Info
          </p>
          {editing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <Input label="Name" value={name} onChange={e => setName(e.target.value)} />
              <Input label="Phone" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Phone number" />
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button fullWidth variant="ghost" onClick={() => {
                  setName(userProfile?.name || '');
                  setPhone(userProfile?.phone || '');
                  setEditing(false);
                }}>Cancel</Button>
                <Button fullWidth loading={saving} onClick={handleSave}>Save</Button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <span style={{ color: 'var(--text-muted)', fontSize: '12px', fontWeight: 500 }}>Name</span>
                <p style={{ fontWeight: 600, color: 'var(--text)', marginTop: '4px' }}>{userProfile?.name}</p>
              </div>
              {userProfile?.email && (
                <div>
                  <span style={{ color: 'var(--text-muted)', fontSize: '12px', fontWeight: 500 }}>Email</span>
                  <p style={{ fontWeight: 600, color: 'var(--text)', marginTop: '4px' }}>{userProfile?.email}</p>
                </div>
              )}
              {userProfile?.phone && (
                <div>
                  <span style={{ color: 'var(--text-muted)', fontSize: '12px', fontWeight: 500 }}>Phone</span>
                  <p style={{ fontWeight: 600, color: 'var(--text)', marginTop: '4px' }}>{userProfile?.phone}</p>
                </div>
              )}
              <Button variant="outline" fullWidth onClick={() => setEditing(true)}>
                <Pencil size={16} /> Edit Profile
              </Button>
            </div>
          )}
        </Card>

        <Button fullWidth variant="danger" onClick={handleLogout}>
          <LogOut size={16} /> Sign Out
        </Button>
      </div>
    </div>
  );
};
