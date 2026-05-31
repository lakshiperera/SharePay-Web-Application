// src/components/auth/AuthPage.jsx
import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Input, Divider } from '../common/UI';
import {
  loginWithEmail, registerWithEmail,
  setupRecaptcha, sendOtp, verifyOtp,
} from '../../services/authService';

const TAB = { LOGIN: 'login', REGISTER: 'register' };
const PHONE_STEP = { INPUT: 'input', OTP: 'otp' };

export const AuthPage = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState(TAB.LOGIN);
  const [mode, setMode] = useState('email'); // 'email' | 'phone'
  const [phoneStep, setPhoneStep] = useState(PHONE_STEP.INPUT);
  const [loading, setLoading] = useState(false);
  const recaptchaRef = useRef(null);

  // Form state
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', otp: '' });
  const [errors, setErrors] = useState({});

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const validate = () => {
    const e = {};
    if (mode === 'email') {
      if (tab === TAB.REGISTER && !form.name.trim()) e.name = 'Name required';
      if (!form.email.includes('@')) e.email = 'Valid email required';
      if (form.password.length < 6) e.password = 'Min 6 characters';
    } else {
      if (phoneStep === PHONE_STEP.INPUT && !form.phone.match(/^\+\d{8,15}$/)) {
        e.phone = 'Include country code (e.g. +94771234567)';
      }
      if (phoneStep === PHONE_STEP.OTP && form.otp.length !== 6) {
        e.otp = '6-digit OTP required';
      }
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleEmailSubmit = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      if (tab === TAB.LOGIN) {
        await loginWithEmail({ email: form.email, password: form.password });
      } else {
        await registerWithEmail({ name: form.name, email: form.email, password: form.password });
      }
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.message.replace('Firebase: ', '').replace(/\(.*\)/, ''));
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      setupRecaptcha('recaptcha-container');
      await sendOtp(form.phone);
      setPhoneStep(PHONE_STEP.OTP);
      toast.success('OTP sent!');
    } catch (err) {
      toast.error('Failed to send OTP. Check phone number.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      await verifyOtp(form.otp);
      navigate('/dashboard');
    } catch (err) {
      toast.error('Invalid OTP. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '24px', background: 'var(--bg)',
    }}>
      <div style={{ width: '100%', maxWidth: '380px' }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <div style={{
            width: 64, height: 64, borderRadius: '20px',
            background: 'linear-gradient(135deg, var(--primary), #0d8c3c)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '30px', margin: '0 auto 16px',
            boxShadow: '0 8px 32px rgba(29,185,84,0.3)',
          }}>🍽️</div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, marginBottom: '4px' }}>SplitEasy</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Split bills, not friendships</p>
        </div>

        {/* Tabs */}
        <div style={{
          display: 'flex', background: 'var(--bg-card2)',
          borderRadius: '12px', padding: '4px', marginBottom: '24px',
        }}>
          {[TAB.LOGIN, TAB.REGISTER].map(t => (
            <button key={t} onClick={() => { setTab(t); setErrors({}); }}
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

        {/* Mode toggle */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
          {['email', 'phone'].map(m => (
            <button key={m} onClick={() => { setMode(m); setPhoneStep(PHONE_STEP.INPUT); setErrors({}); }}
              style={{
                flex: 1, padding: '10px', borderRadius: '10px', fontSize: '13px', fontWeight: 600,
                background: mode === m ? 'var(--primary)22' : 'transparent',
                color: mode === m ? 'var(--primary)' : 'var(--text-muted)',
                border: `1px solid ${mode === m ? 'var(--primary)' : 'var(--border)'}`,
                cursor: 'pointer',
              }}>
              {m === 'email' ? '📧 Email' : '📱 Phone'}
            </button>
          ))}
        </div>

        {/* Form */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {mode === 'email' ? (
            <>
              {tab === TAB.REGISTER && (
                <Input label="Full Name" placeholder="Your name" value={form.name}
                  onChange={e => set('name', e.target.value)} error={errors.name} />
              )}
              <Input label="Email" type="email" placeholder="you@email.com" value={form.email}
                onChange={e => set('email', e.target.value)} error={errors.email} />
              <Input label="Password" type="password" placeholder="••••••••" value={form.password}
                onChange={e => set('password', e.target.value)} error={errors.password} />
              <Button fullWidth loading={loading} onClick={handleEmailSubmit} size="lg" style={{ marginTop: '8px' }}>
                {tab === TAB.LOGIN ? 'Login' : 'Create Account'}
              </Button>
            </>
          ) : (
            <>
              {phoneStep === PHONE_STEP.INPUT ? (
                <>
                  <Input label="Phone Number" placeholder="+94 77 123 4567" value={form.phone}
                    onChange={e => set('phone', e.target.value)} error={errors.phone}
                    type="tel" />
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Include country code. Sri Lanka: +94
                  </p>
                  <Button fullWidth loading={loading} onClick={handleSendOtp} size="lg">
                    Send OTP
                  </Button>
                </>
              ) : (
                <>
                  <div style={{ textAlign: 'center', marginBottom: '8px' }}>
                    <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>
                      OTP sent to {form.phone}
                    </p>
                  </div>
                  <Input label="Enter OTP" placeholder="123456" value={form.otp}
                    onChange={e => set('otp', e.target.value)} error={errors.otp}
                    type="number" maxLength={6} style={{ letterSpacing: '8px', textAlign: 'center', fontSize: '20px' }} />
                  <Button fullWidth loading={loading} onClick={handleVerifyOtp} size="lg">
                    Verify OTP
                  </Button>
                  <Button fullWidth variant="ghost" onClick={() => setPhoneStep(PHONE_STEP.INPUT)}>
                    Change number
                  </Button>
                </>
              )}
            </>
          )}
        </div>

        <div id="recaptcha-container" ref={recaptchaRef} />
      </div>
    </div>
  );
};
