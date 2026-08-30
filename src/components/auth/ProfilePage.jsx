// src/components/auth/ProfilePage.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { updateUserProfile } from '../../services/userService';
import { updateUserEmail } from '../../services/authService';
import { Avatar, Button, Input, Card, PageHeader, Modal } from '../common/UI';
import { LogOut, Pencil, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react';

export const ProfilePage = () => {
  const navigate = useNavigate();
  const { currentUser, userProfile, refreshProfile, logOut, isEmailVerified, sendVerification } = useAuth();
  const isMobile = useIsMobile();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(userProfile?.name || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [saving, setSaving] = useState(false);

  // Email update modal state
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);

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

  const handleResendVerification = async () => {
    if (resendingVerification || !currentUser?.email) return;
    setResendingVerification(true);
    try {
      await sendVerification();
      toast.success(`Verification email sent to ${currentUser.email}!`);
    } catch (err) {
      console.error('Verification send error:', err);
      if (err.code === 'auth/too-many-requests') {
        toast.error('Too many requests. Please wait a moment before trying again.');
      } else {
        toast.error(err.message || 'Failed to send verification email');
      }
    } finally {
      setResendingVerification(false);
    }
  };

  const [emailModalError, setEmailModalError] = useState('');

  const handleUpdateEmail = async (e) => {
    e.preventDefault();
    setEmailModalError('');

    const trimmedNewEmail = newEmail.trim();
    if (!trimmedNewEmail || !trimmedNewEmail.includes('@') || !trimmedNewEmail.includes('.')) {
      setEmailModalError('Please enter a valid email address');
      return;
    }

    if (currentUser?.email && trimmedNewEmail.toLowerCase() === currentUser.email.toLowerCase()) {
      setEmailModalError('New email must be different from your current email');
      return;
    }

    setEmailLoading(true);
    try {
      await updateUserEmail(trimmedNewEmail, emailPassword);
      toast.success(`Verification email sent to ${trimmedNewEmail}! Check your inbox to confirm.`);
      setShowEmailModal(false);
      setNewEmail('');
      setEmailPassword('');
      setEmailModalError('');
    } catch (err) {
      console.error('Email update error:', err);
      const errorCode = err.code || '';
      if (errorCode === 'auth/wrong-password' || errorCode === 'auth/invalid-credential') {
        setEmailModalError('Incorrect current password. Please check and try again.');
      } else if (errorCode === 'auth/requires-recent-login') {
        setEmailModalError('Please enter your current password to confirm this email change.');
      } else if (errorCode === 'auth/email-already-in-use') {
        setEmailModalError('This email address is already in use by another account.');
      } else if (errorCode === 'auth/invalid-email') {
        setEmailModalError('Please enter a valid email address.');
      } else {
        setEmailModalError(err.message || 'Failed to send verification email. Please try again.');
      }
    } finally {
      setEmailLoading(false);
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

              {/* Email Section with Status & Actions */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '12px', fontWeight: 500 }}>Email</span>
                  {currentUser?.email && (
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-full)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: isEmailVerified ? 'rgba(76, 175, 80, 0.15)' : '#FEF3C7',
                        color: isEmailVerified ? '#2E7D32' : '#92400E',
                      }}
                    >
                      {isEmailVerified ? (
                        <>
                          <CheckCircle2 size={12} /> Verified
                        </>
                      ) : (
                        <>
                          <AlertTriangle size={12} /> Unverified
                        </>
                      )}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
                  <p style={{ fontWeight: 600, color: 'var(--text)' }}>
                    {userProfile?.email || currentUser?.email || 'No email attached'}
                  </p>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    {!isEmailVerified && currentUser?.email && (
                      <button
                        onClick={handleResendVerification}
                        disabled={resendingVerification}
                        style={{
                          background: 'var(--primary-light)',
                          color: 'var(--primary)',
                          border: 'none',
                          borderRadius: 'var(--radius-md)',
                          padding: '4px 8px',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: resendingVerification ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {resendingVerification ? 'Sending...' : 'Verify'}
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setNewEmail('');
                        setEmailPassword('');
                        setShowEmailModal(true);
                      }}
                      style={{
                        background: 'transparent',
                        color: 'var(--primary)',
                        border: 'none',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        padding: '4px 6px',
                      }}
                    >
                      Change
                    </button>
                  </div>
                </div>
              </div>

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

      {/* Update Email Modal */}
      <Modal open={showEmailModal} onClose={() => { setShowEmailModal(false); setEmailModalError(''); }} title="Update Email Address">
        <form onSubmit={handleUpdateEmail} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {emailModalError && (
            <div
              style={{
                background: 'var(--danger-light)',
                border: '1px solid var(--danger)',
                borderRadius: 'var(--radius-md)',
                padding: '10px 14px',
                fontSize: '13px',
                color: 'var(--danger)',
                display: 'flex',
                gap: '8px',
                alignItems: 'center',
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{emailModalError}</span>
            </div>
          )}

          <div>
            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>Current Email</label>
            <div
              style={{
                marginTop: '4px',
                padding: '10px 14px',
                background: 'var(--surface2)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text)',
                fontSize: '14px',
                fontWeight: 500,
                border: '1px solid var(--border)',
              }}
            >
              {currentUser?.email || 'None'}
            </div>
          </div>

          <Input
            type="email"
            label="New Email Address"
            placeholder="newemail@example.com"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            required
          />

          {currentUser?.providerData?.some((p) => p.providerId === 'password') && (
            <Input
              type="password"
              label="Current Password (for verification)"
              placeholder="Enter your current password"
              value={emailPassword}
              onChange={(e) => setEmailPassword(e.target.value)}
            />
          )}

          <div
            style={{
              background: 'var(--surface2)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 14px',
              border: '1px solid var(--border)',
              fontSize: '12px',
              color: 'var(--text-muted)',
              lineHeight: '1.5',
            }}
          >
            🔒 <strong>Verification Process:</strong> A confirmation link will be sent to the new email address. Once you click that link, your email will automatically update across your account.
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
            <Button fullWidth variant="ghost" type="button" onClick={() => setShowEmailModal(false)}>
              Cancel
            </Button>
            <Button fullWidth loading={emailLoading} type="submit">
              Send Verification Email
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

