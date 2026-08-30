// src/components/auth/ResetPasswordPage.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { resetPassword, confirmResetPassword, verifyResetCode } from '../../services/authService';
import { useIsMobile } from '../../hooks/useIsMobile';
import { Spinner } from '../common/UI';
import { Mail, ArrowLeft, CheckCircle2, AlertCircle, Send, Lock, Eye, EyeOff } from 'lucide-react';

const InputWithIcon = ({ icon: Icon, ...props }) => (
  <div style={{ position: 'relative' }}>
    {Icon && (
      <Icon
        size={18}
        style={{
          position: 'absolute',
          left: '14px',
          top: '50%',
          transform: 'translateY(-50%)',
          color: 'var(--text-muted)',
          pointerEvents: 'none',
        }}
      />
    )}
    <input
      style={{
        width: '100%',
        height: '52px',
        paddingLeft: Icon ? '44px' : '16px',
        paddingRight: '16px',
        background: 'var(--surface2)',
        border: '1.5px solid var(--border)',
        borderRadius: 'var(--radius-md)',
        color: 'var(--text)',
        fontSize: '15px',
        fontFamily: 'var(--font)',
        outline: 'none',
        transition: 'all 0.2s ease',
      }}
      onFocus={(e) => {
        e.target.style.borderColor = 'var(--border-focus)';
        e.target.style.boxShadow = '0 0 0 3px var(--primary-glow)';
      }}
      onBlur={(e) => {
        e.target.style.borderColor = 'var(--border)';
        e.target.style.boxShadow = 'none';
      }}
      {...props}
    />
  </div>
);

export const ResetPasswordPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isMobile = useIsMobile();

  // URL query params
  const oobCode = searchParams.get('oobCode');

  // Request Reset Link State (when no oobCode)
  const [email, setEmail] = useState('');
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Confirm Reset State (when oobCode is present)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [error, setError] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [codeValidating, setCodeValidating] = useState(!!oobCode);
  const [invalidCodeError, setInvalidCodeError] = useState('');

  // If oobCode is present, verify code validity on mount
  useEffect(() => {
    if (oobCode) {
      setCodeValidating(true);
      verifyResetCode(oobCode)
        .then((userEmail) => {
          setAccountEmail(userEmail || '');
          setCodeValidating(false);
        })
        .catch((err) => {
          console.warn('Verify reset code error:', err);
          setInvalidCodeError('This password reset link is invalid, expired, or has already been used.');
          setCodeValidating(false);
        });
    }
  }, [oobCode]);

  const startCooldown = () => {
    setCooldown(45);
    const interval = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // Submit handler for requesting a password reset email
  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }

    setRequestLoading(true);
    try {
      await resetPassword(trimmedEmail);
    } catch (err) {
      console.warn('Password reset request error:', err);
    } finally {
      setRequestLoading(false);
      setRequestSent(true);
      startCooldown();
      toast.success('If an account exists for this email, a reset link has been sent');
    }
  };

  // Submit handler for setting new password with oobCode
  const handleConfirmSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!newPassword || newPassword.length < 6) {
      setError('New password must be at least 6 characters');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setConfirmLoading(true);
    try {
      await confirmResetPassword(oobCode, newPassword);
      setResetSuccess(true);
      toast.success('Password reset successfully! You can now log in.');
    } catch (err) {
      console.error('Confirm password reset error:', err);
      const errorCode = err.code || '';
      if (errorCode === 'auth/expired-action-code' || errorCode === 'auth/invalid-action-code') {
        setError('This reset link has expired or is invalid. Please request a new one.');
      } else if (errorCode === 'auth/weak-password') {
        setError('Password should be at least 6 characters.');
      } else {
        setError(err.message || 'Failed to reset password. Please try again.');
      }
    } finally {
      setConfirmLoading(false);
    }
  };

  // ── RENDER CONTENT ────────────────────────────────────────────────────────

  // 1. Validating oobCode loading state
  if (oobCode && codeValidating) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
        <div style={{ textAlign: 'center' }}>
          <Spinner size={36} color="var(--primary)" />
          <p style={{ marginTop: '16px', fontSize: '14px', color: 'var(--text-muted)' }}>Verifying password reset link...</p>
        </div>
      </div>
    );
  }

  // 2. oobCode is invalid or expired
  if (oobCode && invalidCodeError) {
    const invalidContent = (
      <div style={{ textAlign: 'center' }}>
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'var(--danger-light)',
            color: 'var(--danger)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 20px',
          }}
        >
          <AlertCircle size={36} />
        </div>
        <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text)', marginBottom: '8px' }}>
          Link Expired or Invalid
        </h1>
        <p style={{ fontSize: '14px', color: 'var(--text-muted)', lineHeight: '1.6', marginBottom: '24px' }}>
          {invalidCodeError}
        </p>
        <button
          onClick={() => navigate('/reset')}
          style={{
            background: 'var(--primary)',
            color: '#FFFFFF',
            width: '100%',
            height: '48px',
            borderRadius: 'var(--radius-md)',
            fontSize: '14px',
            fontWeight: 700,
            border: 'none',
            cursor: 'pointer',
            marginBottom: '12px',
          }}
        >
          Request New Reset Link
        </button>
        <button
          onClick={() => navigate('/login')}
          style={{
            background: 'transparent',
            color: 'var(--text-muted)',
            width: '100%',
            height: '40px',
            borderRadius: 'var(--radius-md)',
            fontSize: '13px',
            fontWeight: 600,
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Back to Login
        </button>
      </div>
    );

    return renderLayout(invalidContent);
  }

  // 3. New password set successfully with oobCode
  if (oobCode && resetSuccess) {
    const successContent = (
      <div style={{ textAlign: 'center' }}>
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(76, 175, 80, 0.12)',
            color: '#4CAF50',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 20px',
          }}
        >
          <CheckCircle2 size={36} />
        </div>
        <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text)', marginBottom: '8px' }}>
          Password Reset Complete
        </h1>
        <p style={{ fontSize: '14px', color: 'var(--text-muted)', lineHeight: '1.6', marginBottom: '24px' }}>
          Your password has been changed successfully. You can now sign in with your new password.
        </p>
        <button
          onClick={() => navigate('/login')}
          style={{
            background: 'linear-gradient(135deg, #4CAF50, #43A047)',
            color: '#FFFFFF',
            width: '100%',
            height: '52px',
            borderRadius: 'var(--radius-md)',
            fontSize: '15px',
            fontWeight: 700,
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 4px 16px rgba(76,175,80,0.35)',
          }}
        >
          Sign In Now
        </button>
      </div>
    );

    return renderLayout(successContent);
  }

  // 4. Form to enter new password (oobCode is valid)
  if (oobCode) {
    const setNewPasswordContent = (
      <>
        <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text)', textAlign: 'center', marginBottom: '6px' }}>
          Set New Password
        </h1>
        <p style={{ fontSize: '14px', color: 'var(--text-muted)', textAlign: 'center', marginBottom: '24px' }}>
          {accountEmail ? `Enter a new password for ${accountEmail}` : 'Enter your new account password'}
        </p>

        {error && (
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
              marginBottom: '20px',
            }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleConfirmSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ position: 'relative' }}>
            <Lock size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="New Password (min 6 characters)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={6}
              style={{
                width: '100%',
                height: '52px',
                paddingLeft: '44px',
                paddingRight: '44px',
                background: 'var(--surface2)',
                border: '1.5px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text)',
                fontSize: '15px',
                outline: 'none',
              }}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              style={{ position: 'absolute', right: '14px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <div style={{ position: 'relative' }}>
            <Lock size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Confirm New Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={6}
              style={{
                width: '100%',
                height: '52px',
                paddingLeft: '44px',
                paddingRight: '16px',
                background: 'var(--surface2)',
                border: '1.5px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text)',
                fontSize: '15px',
                outline: 'none',
              }}
            />
          </div>

          <button
            type="submit"
            disabled={confirmLoading}
            style={{
              background: confirmLoading ? 'var(--text-muted)' : 'linear-gradient(135deg, #2196F3, #1976D2)',
              color: '#FFFFFF',
              width: '100%',
              height: '52px',
              borderRadius: 'var(--radius-md)',
              fontSize: '16px',
              fontWeight: 700,
              border: 'none',
              cursor: confirmLoading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: '0 4px 16px rgba(33,150,243,0.35)',
              marginTop: '6px',
            }}
          >
            {confirmLoading ? <Spinner size={18} color="#fff" /> : null}
            <span>{confirmLoading ? 'Updating Password...' : 'Save New Password'}</span>
          </button>
        </form>
      </>
    );

    return renderLayout(setNewPasswordContent);
  }

  // 5. Standard Form: Request password reset link (no oobCode)
  const formContent = requestSent ? (
    <div style={{ textAlign: 'center' }}>
      <div
        style={{
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          background: 'rgba(76, 175, 80, 0.12)',
          color: '#4CAF50',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 20px',
        }}
      >
        <CheckCircle2 size={36} />
      </div>

      <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text)', marginBottom: '8px' }}>
        Check Your Email
      </h1>

      <p style={{ fontSize: '14px', color: 'var(--text-muted)', lineHeight: '1.6', marginBottom: '24px' }}>
        If an account exists for <strong style={{ color: 'var(--text)' }}>{email}</strong>, a reset link has been sent. Please follow the link in the email to set a new password.
      </p>

      <div
        style={{
          background: 'var(--surface2)',
          borderRadius: 'var(--radius-md)',
          padding: '14px 16px',
          fontSize: '13px',
          color: 'var(--text-muted)',
          lineHeight: '1.5',
          textAlign: 'left',
          marginBottom: '24px',
          border: '1px solid var(--border)',
        }}
      >
        💡 <strong>Tip:</strong> If you don't see the email within a couple of minutes, please check your spam or junk folder.
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <button
          onClick={handleRequestSubmit}
          disabled={requestLoading || cooldown > 0}
          style={{
            background: cooldown > 0 ? 'var(--surface2)' : 'var(--primary)',
            color: cooldown > 0 ? 'var(--text-muted)' : '#FFFFFF',
            width: '100%',
            height: '48px',
            borderRadius: 'var(--radius-md)',
            fontSize: '14px',
            fontWeight: 600,
            border: cooldown > 0 ? '1px solid var(--border)' : 'none',
            cursor: (requestLoading || cooldown > 0) ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            transition: 'all 0.2s ease',
          }}
        >
          {requestLoading ? <Spinner size={16} color="#fff" /> : <Send size={16} />}
          <span>{cooldown > 0 ? `Resend email in ${cooldown}s` : 'Resend Reset Link'}</span>
        </button>

        <button
          onClick={() => navigate('/login')}
          style={{
            background: 'transparent',
            color: 'var(--text)',
            width: '100%',
            height: '48px',
            borderRadius: 'var(--radius-md)',
            fontSize: '14px',
            fontWeight: 600,
            border: '1.5px solid var(--border)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <ArrowLeft size={16} />
          <span>Back to Sign In</span>
        </button>
      </div>
    </div>
  ) : (
    <>
      <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text)', textAlign: 'center', marginBottom: '6px' }}>
        Forgot Password?
      </h1>
      <p style={{ fontSize: '14px', color: 'var(--text-muted)', textAlign: 'center', marginBottom: '28px', lineHeight: '1.5' }}>
        Enter your registered email address and we will send you a secure link to reset your account password.
      </p>

      {error && (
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
            marginBottom: '20px',
          }}
        >
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleRequestSubmit}>
        <div style={{ marginBottom: '20px' }}>
          <InputWithIcon
            icon={Mail}
            type="email"
            placeholder="Enter your email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={requestLoading}
            required
          />
        </div>

        <button
          type="submit"
          disabled={requestLoading}
          style={{
            background: requestLoading ? 'var(--text-muted)' : 'linear-gradient(135deg, #2196F3, #1976D2)',
            color: '#FFFFFF',
            width: '100%',
            height: '52px',
            borderRadius: 'var(--radius-md)',
            fontSize: '16px',
            fontWeight: 700,
            border: 'none',
            boxShadow: '0 4px 16px rgba(33,150,243,0.35)',
            cursor: requestLoading ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            marginBottom: '20px',
          }}
        >
          {requestLoading ? <Spinner size={18} color="#fff" /> : null}
          <span>{requestLoading ? 'Sending link...' : 'Send Reset Link'}</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/login')}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            fontSize: '14px',
            color: 'var(--primary)',
            fontWeight: 600,
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            width: '100%',
            padding: '8px',
          }}
        >
          <ArrowLeft size={16} />
          <span>Back to Sign In</span>
        </button>
      </form>
    </>
  );

  return renderLayout(formContent);

  function renderLayout(content) {
    if (isMobile) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            minHeight: '100vh',
            background: 'var(--bg)',
            padding: '0 24px',
            paddingTop: '48px',
            paddingBottom: '32px',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              background: 'var(--surface)',
              borderRadius: 'var(--radius-xl)',
              padding: '32px 24px',
              boxShadow: 'var(--shadow-md)',
              border: '1px solid var(--border)',
            }}
          >
            <img
              src="/img/logo.png"
              alt="SharePay"
              style={{
                height: '48px',
                margin: '0 auto 20px',
                display: 'block',
                objectFit: 'contain',
              }}
            />
            {content}
          </div>
        </div>
      );
    }

    return (
      <div style={{ display: 'flex', minHeight: '100vh' }}>
        <div
          style={{
            width: '50%',
            background: 'linear-gradient(145deg, #1976D2, #4CAF50)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '48px',
            color: '#fff',
          }}
        >
          <img
            src="/img/logo.png"
            alt="SharePay"
            style={{ height: '80px', marginBottom: '16px', objectFit: 'contain' }}
          />
          <div style={{ display: 'flex', gap: '4px', marginBottom: '12px' }}>
            <span style={{ color: '#fff', fontSize: '32px', fontWeight: 800 }}>Share</span>
            <span style={{ color: 'rgba(255,255,255,0.75)', fontSize: '32px', fontWeight: 700 }}>Pay</span>
          </div>
          <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: '16px', textAlign: 'center', marginBottom: '32px' }}>
            Account Security & Recovery
          </p>
          <div style={{ fontSize: '14px', textAlign: 'center', lineHeight: '1.8' }}>
            <p style={{ marginBottom: '12px' }}>✓ Fast and secure recovery link</p>
            <p style={{ marginBottom: '12px' }}>✓ Instant email delivery</p>
            <p>✓ Restore access safely</p>
          </div>
        </div>

        <div
          style={{
            width: '50%',
            background: 'var(--bg-pure)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '48px',
          }}
        >
          <div style={{ width: '100%', maxWidth: '400px' }}>
            {content}
          </div>
        </div>
      </div>
    );
  }
};


