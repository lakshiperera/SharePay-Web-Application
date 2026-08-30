// src/components/auth/Login.jsx
import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { signInWithEmail, signInWithGoogle, resetPassword } from '../../services/authService';
import { Spinner, Modal, Button, Input } from '../common/UI';
import { Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';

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

export const Login = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { signIn } = useAuth();
  const isMobile = useIsMobile();
  const inviteToken = searchParams.get('invite');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Forgot Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSubmitted, setForgotSubmitted] = useState(false);
  const [forgotCooldown, setForgotCooldown] = useState(0);

  const startForgotCooldown = () => {
    setForgotCooldown(45);
    const interval = setInterval(() => {
      setForgotCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);

    try {
      const user = await signInWithGoogle();
      if (user) {
        await signIn(user);
        if (inviteToken) {
          navigate(`/invite?invite=${inviteToken}`);
        } else {
          navigate('/dashboard');
        }
      }
    } catch (err) {
      const errorCode = err.code || err.message;
      setError(errorCode || 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password.trim()) {
      setError('Please enter both email and password');
      return;
    }

    setLoading(true);
    try {
      const user = await signInWithEmail(email, password);
      if (user) {
        await signIn(user);
        
        // If there's an invite token, navigate to invite page
        if (inviteToken) {
          navigate(`/invite?invite=${inviteToken}`);
        } else {
          navigate('/dashboard');
        }
      }
    } catch (err) {
      const errorCode = err.code || err.message;
      const errorMessages = {
        'auth/user-not-found': 'No account found with this email',
        'auth/wrong-password': 'Incorrect password. Please try again',
        'auth/invalid-email': 'Please enter a valid email address',
        'auth/too-many-requests': 'Too many login attempts. Try again later',
      };
      setError(errorMessages[errorCode] || err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordSubmit = async (e) => {
    e.preventDefault();
    const trimmedEmail = forgotEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      toast.error('Please enter a valid email address');
      return;
    }

    setForgotLoading(true);
    try {
      await resetPassword(trimmedEmail);
    } catch (err) {
      // Don't leak registered emails; log internally only if not user-not-found
      console.warn('Password reset request error:', err);
    } finally {
      setForgotLoading(false);
      setForgotSubmitted(true);
      startForgotCooldown();
      toast.success('If an account exists for this email, a reset link has been sent');
    }
  };

  const formContent = (
    <>
      {/* Title & Subtitle */}
      <h1 style={{
        fontSize: '26px',
        fontWeight: 800,
        color: 'var(--text)',
        textAlign: 'center',
        marginBottom: '28px',
      }}>
        Welcome back
      </h1>

      {/* Error Alert */}
      {error && (
        <div style={{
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
        }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {/* Email Input */}
      <div style={{ marginBottom: '14px' }}>
        <InputWithIcon
          icon={Mail}
          type="email"
          placeholder="Email Address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={loading}
        />
      </div>

      {/* Password Input */}
      <div style={{ marginBottom: '8px', position: 'relative' }}>
        <div style={{ position: 'relative' }}>
          <Lock
            size={18}
            style={{
              position: 'absolute',
              left: '14px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
              zIndex: 1,
            }}
          />
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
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
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            style={{
              position: 'absolute',
              right: '14px',
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-muted)',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
            }}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      {/* Forgot Password */}
      <button
        type="button"
        onClick={() => {
          setForgotEmail(email || '');
          setForgotSubmitted(false);
          setShowForgotModal(true);
        }}
        style={{
          fontSize: '13px',
          color: 'var(--primary)',
          fontWeight: 600,
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          textAlign: 'right',
          width: '100%',
          marginBottom: '16px',
        }}
      >
        Forgot password?
      </button>

      {/* Sign In Button */}
      <button
        onClick={handleLogin}
        disabled={loading}
        style={{
          background: loading ? 'var(--text-muted)' : 'linear-gradient(135deg, #4CAF50, #43A047)',
          color: '#FFFFFF',
          width: '100%',
          height: '52px',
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
      >
        {loading ? <Spinner size={18} color="#fff" /> : null}
        <span>{loading ? 'Signing in...' : 'Login'}</span>
      </button>

      {/* Divider */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        margin: '20px 0',
      }}>
        <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
        <span style={{ fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>or</span>
        <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
      </div>

      {/* Google Sign In */}
      <button
        onClick={handleGoogleLogin}
        disabled={loading}
        style={{
          background: 'var(--surface2)',
          color: 'var(--text)',
          width: '100%',
          height: '52px',
          borderRadius: 'var(--radius-md)',
          fontSize: '15px',
          fontWeight: 600,
          border: '1.5px solid var(--border)',
          cursor: loading ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '12px',
          transition: 'all 0.2s ease',
          marginBottom: '20px',
        }}
      >
        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" style={{ width: 18, height: 18 }} />
        Sign in with Google
      </button>

      {/* Sign Up Link */}
      <p style={{
        textAlign: 'center',
        fontSize: '14px',
        color: 'var(--text-muted)',
      }}>
        New User?{' '}
        <span
          onClick={() => navigate('/register')}
          style={{
            color: 'var(--primary)',
            fontWeight: 700,
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          Create account
        </span>
      </p>
    </>
  );

  const forgotModal = (
    <Modal open={showForgotModal} onClose={() => setShowForgotModal(false)} title="Reset Password">
      {forgotSubmitted ? (
        <div style={{ textAlign: 'center', padding: '12px 0' }}>
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '50%',
              background: 'rgba(76, 175, 80, 0.12)',
              color: '#4CAF50',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <CheckCircle2 size={30} />
          </div>
          <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text)', marginBottom: '8px' }}>
            Check Your Email
          </h3>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)', lineHeight: '1.5', marginBottom: '20px' }}>
            If an account exists for <strong>{forgotEmail}</strong>, a reset link has been sent. Please check your inbox and follow the instructions.
          </p>
          <div style={{ display: 'flex', gap: '10px' }}>
            <Button
              fullWidth
              variant="outline"
              type="button"
              disabled={forgotCooldown > 0 || forgotLoading}
              onClick={handleForgotPasswordSubmit}
            >
              {forgotCooldown > 0 ? `Resend (${forgotCooldown}s)` : 'Resend Link'}
            </Button>
            <Button
              fullWidth
              type="button"
              onClick={() => setShowForgotModal(false)}
            >
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleForgotPasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)', lineHeight: '1.4' }}>
            Enter your email address and we'll send you a link to reset your account password.
          </p>
          <Input
            type="email"
            label="Email Address"
            placeholder="Enter your registered email"
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
            required
            autoFocus
          />
          <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
            <Button fullWidth variant="ghost" type="button" onClick={() => setShowForgotModal(false)}>
              Cancel
            </Button>
            <Button fullWidth loading={forgotLoading} type="submit">
              Send Reset Link
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );

  if (isMobile) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        background: 'var(--bg)',
        padding: '0 24px',
        paddingTop: '48px',
        paddingBottom: '32px',
      }}>
        <div style={{
          background: 'var(--surface)',
          borderRadius: 'var(--radius-xl)',
          padding: '32px 24px',
          boxShadow: 'var(--shadow-md)',
          border: '1px solid var(--border)',
        }}>
          <img
            src="/img/logo.png"
            alt="SharePay"
            style={{
              height: '48px',
              margin: '0 auto 16px',
              display: 'block',
              objectFit: 'contain',
            }}
          />
          {formContent}
        </div>
        {forgotModal}
      </div>
    );
  }

  // DESKTOP LAYOUT
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <div style={{
        width: '50%',
        background: 'linear-gradient(145deg, #4CAF50, #2196F3)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px',
        color: '#fff',
      }}>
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
          Share Expenses, Build Trust
        </p>
        <div style={{ fontSize: '14px', textAlign: 'center', lineHeight: '1.8' }}>
          <p style={{ marginBottom: '12px' }}>✓ Split expenses with friends & groups</p>
          <p style={{ marginBottom: '12px' }}>✓ Track who owes what instantly</p>
          <p>✓ Settle up with one tap</p>
        </div>
      </div>

      <div style={{
        width: '50%',
        background: 'var(--bg-pure)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px',
      }}>
        <div style={{ width: '100%', maxWidth: '400px' }}>
          {formContent}
        </div>
      </div>
      {forgotModal}
    </div>
  );
};

