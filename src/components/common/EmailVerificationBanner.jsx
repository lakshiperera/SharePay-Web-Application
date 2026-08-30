// src/components/common/EmailVerificationBanner.jsx
import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { Mail, RefreshCw, Send, X } from 'lucide-react';
import { Spinner } from './UI';

export const EmailVerificationBanner = () => {
  const { currentUser, isEmailVerified, reloadUser, sendVerification } = useAuth();
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  // If user is not logged in, has no email, is already verified, or dismissed, do not show banner
  if (!currentUser || !currentUser.email || isEmailVerified || dismissed) {
    return null;
  }

  const handleResend = async () => {
    if (cooldown > 0 || sending) return;
    setSending(true);
    try {
      await sendVerification();
      toast.success(`Verification link sent to ${currentUser.email}!`);
      setCooldown(45);
      const timer = setInterval(() => {
        setCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err) {
      console.error('Error sending verification email:', err);
      if (err.code === 'auth/too-many-requests') {
        toast.error('Too many requests. Please wait a moment before trying again.');
      } else {
        toast.error(err.message || 'Failed to send verification email');
      }
    } finally {
      setSending(false);
    }
  };

  const handleCheckVerification = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const refreshedUser = await reloadUser();
      if (refreshedUser?.emailVerified) {
        toast.success('Email verified successfully! 🎉');
      } else {
        toast('Email not verified yet. Please check your inbox and click the verification link.', {
          icon: 'ℹ️',
        });
      }
    } catch (err) {
      console.error('Error checking verification status:', err);
      toast.error('Failed to check verification status');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(234, 88, 12, 0.12))',
        border: '1px solid rgba(245, 158, 11, 0.35)',
        borderRadius: 'var(--radius-lg)',
        padding: '14px 18px',
        marginBottom: '20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        boxShadow: '0 2px 8px rgba(245, 158, 11, 0.08)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
        <div
          style={{
            background: 'rgba(245, 158, 11, 0.2)',
            color: '#D97706',
            borderRadius: '50%',
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            marginTop: '2px',
          }}
        >
          <Mail size={18} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '14px', color: 'var(--text)' }}>
              <span>Verify your email address</span>
              <span
                style={{
                  fontSize: '11px',
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-full)',
                  background: '#FEF3C7',
                  color: '#92400E',
                  fontWeight: 700,
                }}
              >
                Unverified
              </span>
            </div>
            <button
              onClick={() => setDismissed(true)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 'var(--radius-full)',
              }}
              title="Dismiss banner"
            >
              <X size={16} />
            </button>
          </div>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px', lineHeight: '1.4' }}>
            We've sent a verification email to <strong style={{ color: 'var(--text)' }}>{currentUser.email}</strong>. Please check your inbox and verify your email to ensure full account recovery and notifications.
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginLeft: '44px' }}>
        <button
          onClick={handleResend}
          disabled={sending || cooldown > 0}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            background: cooldown > 0 ? 'var(--surface2)' : 'var(--primary)',
            color: cooldown > 0 ? 'var(--text-muted)' : '#FFFFFF',
            border: cooldown > 0 ? '1px solid var(--border)' : 'none',
            borderRadius: 'var(--radius-md)',
            padding: '7px 14px',
            fontSize: '13px',
            fontWeight: 600,
            cursor: (sending || cooldown > 0) ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease',
          }}
        >
          {sending ? (
            <Spinner size={14} color="#fff" />
          ) : (
            <Send size={14} />
          )}
          <span>{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Verification Email'}</span>
        </button>

        <button
          onClick={handleCheckVerification}
          disabled={checking}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            background: 'var(--surface)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: '7px 14px',
            fontSize: '13px',
            fontWeight: 600,
            cursor: checking ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease',
          }}
        >
          {checking ? (
            <Spinner size={14} color="var(--primary)" />
          ) : (
            <RefreshCw size={14} />
          )}
          <span>I've Verified</span>
        </button>
      </div>
    </div>
  );
};
