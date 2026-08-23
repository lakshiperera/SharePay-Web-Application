// src/components/auth/AuthPage.jsx
import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Input } from '../common/UI';
import {
  loginWithEmail, registerWithEmail, signInWithGoogle, signInWithApple,
} from '../../services/authService';

const TAB = { LOGIN: 'login', REGISTER: 'register' };

export const AuthPage = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState(TAB.LOGIN);
  const [loading, setLoading] = useState(false);

  // Form state
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});

  const validate = () => {
    const e = {};
    if (!form.email.includes('@')) e.email = 'Valid email required';
    if (form.password.length < 6) e.password = 'Min 6 characters';
    if (tab === TAB.REGISTER) {
      if (!form.name.trim()) e.name = 'Name required';
      if (!form.phone.trim()) e.phone = 'Phone required';
      if (form.password !== form.confirmPassword) e.confirmPassword = 'Passwords do not match';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      if (tab === TAB.LOGIN) {
        await loginWithEmail({ email: form.email, password: form.password });
        toast.success('Logged in successfully!');
      } else {
        await registerWithEmail({ name: form.name, email: form.email, password: form.password, phone: form.phone });
        toast.success('Account created successfully!');
      }

      if (inviteToken) {
        navigate(`/invite?invite=${inviteToken}`);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      toast.error(err.message.replace('Firebase: ', '').replace(/\(.*\)/, ''));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      const user = await signInWithGoogle();
      toast.success('Signed in with Google!');
      if (inviteToken) {
        navigate(`/invite?invite=${inviteToken}`);
      } else {
        navigate('/onboarding');
      }
    } catch (err) {
      toast.error('Google sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    setLoading(true);
    try {
      const user = await signInWithApple();
      toast.success('Signed in with Apple!');
      if (inviteToken) {
        navigate(`/invite?invite=${inviteToken}`);
      } else {
        navigate('/onboarding');
      }
    } catch (err) {
      toast.error('Apple sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const switchTab = (newTab) => {
    setTab(newTab);
    setErrors({});
    setForm({ name: '', phone: '', email: '', password: '', confirmPassword: '' });
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '24px', background: 'var(--bg)',
    }}>
      <div style={{ width: '100%', maxWidth: '420px' }}>
        {/* Logo Header */}
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <img
            src="/img/logo.png"
            alt="SplitEasy"
            style={{
              
              height: '250px',
              margin: '0 auto 8px',
              display: 'block',
            }}
          />
          <p style={{
            fontSize: '13px',
            color: 'var(--text-muted)',
            textAlign: 'center',
          }}>
            
          </p>
        </div>

        {/* Tabs */}
        <div style={{
          display: 'flex', background: 'var(--bg-card2)',
          borderRadius: '12px', padding: '4px', marginBottom: '24px',
        }}>
          {[TAB.LOGIN, TAB.REGISTER].map(t => (
            <button key={t} onClick={() => switchTab(t)}
              style={{
                flex: 1, padding: '10px', borderRadius: '10px', fontWeight: 600,
                fontSize: '14px', transition: 'all 0.2s',
                background: tab === t ? 'var(--bg-card)' : 'transparent',
                color: tab === t ? 'var(--text)' : 'var(--text-muted)',
                border: tab === t ? '1px solid var(--border)' : 'none',
                cursor: 'pointer',
              }}>
              {t === TAB.LOGIN ? 'Login' : 'Register'}
            </button>
          ))}
        </div>

        {/* Form */}
        <form onSubmit={handleEmailSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {tab === TAB.REGISTER && (
            <Input
              label="Username"
              type="text"
              placeholder="Username"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              error={errors.name}
            />
          )}

          {tab === TAB.REGISTER && (
            <Input
              label="Phone Number"
              type="tel"
              placeholder="+94 77 123 4567"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              error={errors.phone}
            />
          )}

          <Input
            label="Email"
            type="email"
            placeholder="Enter your email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            error={errors.email}
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
            <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-soft)' }}>
              Password
            </label>
            {tab === TAB.LOGIN && (
              <Link
                to="/reset"
                style={{
                  fontSize: '13px',
                  color: 'var(--primary)',
                  fontWeight: '500',
                  textDecoration: 'none',
                }}
              >
                Forgot password?
              </Link>
            )}
          </div>

          <Input
            type="password"
            placeholder="Enter your password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            error={errors.password}
          />
{tab === TAB.REGISTER && (
            <Input
              label="Confirm Password"
              type="password"
              placeholder="Re-enter your password"
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              error={errors.confirmPassword}
            />
          )}
          

          <Button
            fullWidth
            loading={loading}
            type="submit"
            style={{ marginTop: '8px' }}
          >
            {tab === TAB.LOGIN ? 'Sign In' : 'Create Account'}
          </Button>
        </form>

        {/* Divider */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          margin: '24px 0',
          gap: '12px',
        }}>
          <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
          <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>or</span>
          <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
        </div>

        {/* Google Sign-In */}
        <Button
          fullWidth
          variant="outline"
          loading={loading}
          onClick={handleGoogleSignIn}
          style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}
        >
          <span style={{ fontSize: '18px' }}>🔵</span>
          Continue with Google
        </Button>

        <Button
          fullWidth
          variant="outline"
          loading={loading}
          onClick={handleAppleSignIn}
          style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '12px' }}
        >
          <span style={{ fontSize: '18px' }}></span>
          Continue with Apple
        </Button>
      </div>
    </div>
  );
};
