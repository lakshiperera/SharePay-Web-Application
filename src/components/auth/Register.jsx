// src/components/auth/Register.jsx
import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { signUpWithEmail, signInWithGoogle } from '../../services/authService';
import { Spinner } from '../common/UI';
import { Mail, Lock, Eye, EyeOff, AlertCircle } from 'lucide-react';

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

export const Register = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { signUp, signIn } = useAuth();
  const isMobile = useIsMobile();
  const inviteToken = searchParams.get('invite');
  const ghostIdParam = searchParams.get('ghostId');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const storeGhostIdIfNeeded = () => {
    if (ghostIdParam) {
      sessionStorage.setItem('ghostId', ghostIdParam);
    }
  };

  const handleGoogleSignup = async () => {
    setError('');
    setLoading(true);

    try {
      const user = await signInWithGoogle();
      if (user) {
        await signIn(user);
        storeGhostIdIfNeeded();
        if (inviteToken) {
          navigate(`/onboarding?invite=${inviteToken}`);
        } else {
          navigate('/onboarding');
        }
      }
    } catch (err) {
      const errorCode = err.code || err.message;
      setError(errorCode || 'Google sign-up failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password.trim()) {
      setError('Please fill in all fields');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      const tempName = email.split('@')[0];
      const user = await signUpWithEmail(email, password, tempName);
      if (user) {
        await signUp(user);
        storeGhostIdIfNeeded();
        
        if (inviteToken) {
           navigate(`/onboarding?invite=${inviteToken}`);
        } else {
           navigate('/onboarding');
        }
      }
    } catch (err) {
      const errorCode = err.code || err.message;
      const errorMessages = {
        'auth/email-already-in-use': 'This email is already registered',
        'auth/weak-password': 'Password must be at least 6 characters',
        'auth/invalid-email': 'Please enter a valid email address',
        'auth/operation-not-allowed': 'Sign up is currently disabled',
      };
      setError(errorMessages[errorCode] || err.message || 'Registration failed');
    } finally {
      setLoading(false);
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
        marginBottom: '6px',
      }}>
        Create Account
      </h1>
      <p style={{
        fontSize: '14px',
        color: 'var(--text-muted)',
        textAlign: 'center',
        marginBottom: '28px',
      }}>
        Join SharePay today
      </p>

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

      {/* Google Sign Up */}
      <button
        onClick={handleGoogleSignup}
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
        Sign up with Google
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
      <div style={{ marginBottom: '20px', position: 'relative' }}>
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

      {/* Sign Up Button */}
      <button
        onClick={handleRegister}
        disabled={loading}
        style={{
          background: loading ? 'var(--text-muted)' : 'linear-gradient(135deg, #2196F3, #1976D2)',
          color: '#FFFFFF',
          width: '100%',
          height: '52px',
          borderRadius: 'var(--radius-md)',
          fontSize: '16px',
          fontWeight: 700,
          border: 'none',
          boxShadow: '0 4px 16px rgba(33,150,243,0.35)',
          cursor: loading ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          transition: 'all 0.2s ease',
          opacity: loading ? 0.7 : 1,
          marginBottom: '20px',
        }}
      >
        {loading ? <Spinner size={18} color="#fff" /> : null}
        <span>{loading ? 'Creating account...' : 'Create Account'}</span>
      </button>

      {/* Sign In Link */}
      <p style={{
        textAlign: 'center',
        fontSize: '14px',
        color: 'var(--text-muted)',
      }}>
        Already have an account?{' '}
        <span
          onClick={() => navigate('/login')}
          style={{
            color: 'var(--primary)',
            fontWeight: 700,
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          Sign In
        </span>
      </p>
    </>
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
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <div style={{
        width: '50%',
        background: 'linear-gradient(145deg, #df3e3e, #0669eb)',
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
          Join the easiest way to split bills
        </p>
        <div style={{ fontSize: '14px', textAlign: 'center', lineHeight: '1.8' }}>
          <p style={{ marginBottom: '12px' }}>✓ Easy expense splitting</p>
          <p style={{ marginBottom: '12px' }}>✓ Transparent tracking</p>
          <p>✓ Instant settlements</p>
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
    </div>
  );
};
