import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Input } from '../common/UI';
import { sendPasswordResetEmail } from '../../services/authService';

export const ResetPasswordPage = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const validate = () => {
    if (!email.includes('@')) {
      setError('Valid email required');
      return false;
    }
    setError('');
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      await sendPasswordResetEmail(email);
      setSent(true);
      toast.success('Reset link sent to your email!');
      setTimeout(() => navigate('/'), 3000);
    } catch (err) {
      const msg = err.message.replace('Firebase: ', '').split('(')[0].trim();
      toast.error(msg || 'Failed to send reset link');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      background: 'var(--bg)',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '420px',
      }}>
        {/* Logo Header */}
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <img
            src="/img/logo.png"
            alt="SplitEasy"
            style={{
              height: '200px',
              margin: '0 auto 8px',
              display: 'block',
            }}
          />
        
        </div>

        {sent ? (
          <>
            {/* Success Message */}
            <div style={{
              textAlign: 'center',
              padding: '40px 20px',
            }}>
              <div style={{
                fontSize: '56px',
                marginBottom: '20px',
              }}>
                ✓
              </div>
              <h2 style={{
                fontSize: '22px',
                fontWeight: '700',
                marginBottom: '8px',
                color: 'var(--text)',
              }}>
                Check Your Email
              </h2>
              <p style={{
                fontSize: '14px',
                color: 'var(--text-muted)',
                marginBottom: '24px',
                lineHeight: '1.5',
              }}>
                We've sent a password reset link to <strong>{email}</strong>. Click the link to reset your password.
              </p>
              <Button
                fullWidth
                onClick={() => navigate('/')}
              >
                Back to Sign In
              </Button>
            </div>
          </>
        ) : (
          <>
            {/* Heading */}
            <h1 style={{
              fontSize: '24px',
              fontWeight: '700',
              marginBottom: '6px',
              color: 'var(--text)',
            }}>
              Reset Password
            </h1>
            <p style={{
              fontSize: '14px',
              color: 'var(--text-muted)',
              marginBottom: '24px',
              lineHeight: '1.5',
            }}>
              Enter your registered email address and we'll send you a secure link to reset your account password.
            </p>

            {/* Form */}
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <Input
                label="Email Address"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={error}
              />

              <Button
                fullWidth
                loading={loading}
                type="submit"
                style={{ marginTop: '8px' }}
              >
                Send Reset Link
              </Button>
            </form>

            {/* Back Button */}
            <button
              onClick={() => navigate('/')}
              style={{
                marginTop: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '14px',
                color: 'var(--primary)',
                fontWeight: '600',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              ← Back to Login
            </button>
          </>
        )}
      </div>
    </div>
  );
};
