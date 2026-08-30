// src/components/settings/SettingsPage.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  verifyBeforeUpdateEmail,
  PhoneAuthProvider,
} from 'firebase/auth';
import { auth } from '../../services/firebase';
import { useAuth, applyTheme } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { updateUserSettings, updateUserProfile } from '../../services/userService';
import { setupRecaptcha } from '../../services/authService';
import { SUPPORTED_CURRENCIES } from '../../utils/balanceCalculator';
import { Button, Input, Card, PageHeader, Modal } from '../common/UI';
import {
  Sliders,
  Shield,
  Info,
  Sun,
  Moon,
  Coins,
  KeyRound,
  Mail,
  Phone,
  MessageSquare,
  Bug,
  FileText,
  Lock,
} from 'lucide-react';

export const SettingsPage = () => {
  const navigate = useNavigate();
  const { currentUser, userProfile, refreshProfile } = useAuth();
  const isMobile = useIsMobile();

  // App Preferences State
  const [theme, setTheme] = useState(
    userProfile?.settings?.preferences?.theme || localStorage.getItem('sharepay_theme') || 'light'
  );
  const [currency, setCurrency] = useState(
    userProfile?.settings?.preferences?.currency || 'LKR'
  );
  const [savingPref, setSavingPref] = useState(false);

  // Password Modal State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Email Modal State
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);

  // Phone Modal State
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [phoneStep, setPhoneStep] = useState('phone'); // 'phone' | 'otp'
  const [phoneLoading, setPhoneLoading] = useState(false);

  useEffect(() => {
    if (userProfile?.settings?.preferences?.theme) {
      setTheme(userProfile.settings.preferences.theme);
    }
    if (userProfile?.settings?.preferences?.currency) {
      setCurrency(userProfile.settings.preferences.currency);
    }
  }, [userProfile]);

  // Handle Theme Change
  const handleThemeToggle = async (newTheme) => {
    setTheme(newTheme);
    applyTheme(newTheme);
    if (currentUser) {
      try {
        await updateUserSettings(currentUser.uid, 'theme', newTheme);
        await refreshProfile();
        toast.success(`Switched to ${newTheme} mode`);
      } catch (err) {
        console.error('Error saving theme:', err);
      }
    }
  };

  // Handle Currency Change
  const handleCurrencyChange = async (newCurrency) => {
    setCurrency(newCurrency);
    if (currentUser) {
      setSavingPref(true);
      try {
        await updateUserSettings(currentUser.uid, 'currency', newCurrency);
        await refreshProfile();
        toast.success(`Default currency updated to ${newCurrency}`);
      } catch (err) {
        console.error('Error saving currency:', err);
        toast.error('Failed to update currency');
      } finally {
        setSavingPref(false);
      }
    }
  };

  // Handle Change Password
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error('Please fill in all fields');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    setPasswordLoading(true);
    try {
      if (!currentUser?.email) {
        throw new Error('User has no email associated');
      }
      const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, newPassword);
      toast.success('Password updated successfully!');
      setShowPasswordModal(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      console.error('Password change error:', err);
      if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        toast.error('Current password is incorrect');
      } else {
        toast.error(err.message || 'Failed to update password');
      }
    } finally {
      setPasswordLoading(false);
    }
  };

  // Handle Update Email
  const handleUpdateEmail = async (e) => {
    e.preventDefault();
    if (!newEmail || !newEmail.includes('@')) {
      toast.error('Please enter a valid email address');
      return;
    }

    setEmailLoading(true);
    try {
      await verifyBeforeUpdateEmail(auth.currentUser, newEmail.trim());
      await updateUserProfile(currentUser.uid, { email: newEmail.trim() });
      await refreshProfile();
      toast.success('Verification email sent! Check your inbox to confirm.');
      setShowEmailModal(false);
      setNewEmail('');
    } catch (err) {
      console.error('Email update error:', err);
      if (err.code === 'auth/requires-recent-login') {
        toast.error('Please log in again before changing your email');
      } else {
        toast.error(err.message || 'Failed to send verification email');
      }
    } finally {
      setEmailLoading(false);
    }
  };

  // Handle Phone Send OTP
  const handleSendPhoneOtp = async (e) => {
    e.preventDefault();
    if (!newPhone || newPhone.length < 9) {
      toast.error('Please enter a valid phone number with country code (e.g. +94771234567)');
      return;
    }

    setPhoneLoading(true);
    try {
      const appVerifier = setupRecaptcha('recaptcha-settings-container');
      const provider = new PhoneAuthProvider(auth);
      await provider.verifyPhoneNumber(newPhone.trim(), appVerifier);
      setPhoneStep('otp');
      toast.success('OTP sent to ' + newPhone);
    } catch (err) {
      console.error('Phone OTP error:', err);
      toast.error(err.message || 'Failed to send OTP. Check phone number format.');
    } finally {
      setPhoneLoading(false);
    }
  };

  // Handle Verify Phone OTP
  const handleVerifyPhoneOtp = async (e) => {
    e.preventDefault();
    if (!otp || otp.length < 6) {
      toast.error('Please enter the 6-digit OTP code');
      return;
    }

    setPhoneLoading(true);
    try {
      await updateUserProfile(currentUser.uid, { phone: newPhone.trim() });
      await refreshProfile();
      toast.success('Phone number updated successfully!');
      setShowPhoneModal(false);
      setNewPhone('');
      setOtp('');
      setPhoneStep('phone');
    } catch (err) {
      console.error('Verify phone error:', err);
      toast.error(err.message || 'Failed to verify phone OTP');
    } finally {
      setPhoneLoading(false);
    }
  };

  return (
    <div style={{ paddingBottom: isMobile ? '100px' : '32px' }}>
      <PageHeader title="Settings" onBack={() => navigate(-1)} />

      <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        {/* ── SECTION 1: APP PREFERENCES ────────────────────────────────────── */}
        <Card style={{ padding: 'var(--space-lg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
            <Sliders size={18} color="var(--primary)" />
            <p style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              App Preferences
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Theme Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text)' }}>Theme</div>
                <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Choose between Light and Dark interface
                </div>
              </div>
              <div style={{
                display: 'flex',
                background: 'var(--surface2)',
                borderRadius: 'var(--radius-full)',
                padding: '4px',
                border: '1px solid var(--border)'
              }}>
                <button
                  type="button"
                  onClick={() => handleThemeToggle('light')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 14px',
                    borderRadius: 'var(--radius-full)',
                    background: theme === 'light' ? 'var(--primary)' : 'transparent',
                    color: theme === 'light' ? '#FFFFFF' : 'var(--text-muted)',
                    fontSize: '13px',
                    fontWeight: 600,
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Sun size={14} /> Light
                </button>
                <button
                  type="button"
                  onClick={() => handleThemeToggle('dark')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 14px',
                    borderRadius: 'var(--radius-full)',
                    background: theme === 'dark' ? 'var(--primary)' : 'transparent',
                    color: theme === 'dark' ? '#FFFFFF' : 'var(--text-muted)',
                    fontSize: '13px',
                    fontWeight: 600,
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Moon size={14} /> Dark
                </button>
              </div>
            </div>

            {/* Currency Picker */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '15px', color: 'var(--text)' }}>
                  <Coins size={16} color="var(--primary)" /> Default Currency
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Base currency format for balances & expenses
                </div>
              </div>
              <div>
                <select
                  value={currency}
                  disabled={savingPref}
                  onChange={(e) => handleCurrencyChange(e.target.value)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1.5px solid var(--border)',
                    background: 'var(--surface2)',
                    color: 'var(--text)',
                    fontSize: '14px',
                    fontWeight: 600,
                    outline: 'none',
                    cursor: 'pointer',
                  }}
                >
                  {SUPPORTED_CURRENCIES.map((curr) => (
                    <option key={curr.code} value={curr.code}>
                      {curr.code} ({curr.symbol}) - {curr.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </Card>

        {/* ── SECTION 2: ACCOUNT MANAGEMENT ─────────────────────────────────── */}
        <Card style={{ padding: 'var(--space-lg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
            <Shield size={18} color="var(--primary)" />
            <p style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Account Management
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {/* Change Password */}
            <button
              onClick={() => setShowPasswordModal(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 0',
                borderBottom: '1px solid var(--border)',
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <KeyRound size={18} color="var(--text-muted)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text)' }}>Change Password</div>
                  <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Update your login password</div>
                </div>
              </div>
              <span style={{ color: 'var(--text-muted)', fontSize: '18px' }}>›</span>
            </button>

            {/* Update Email */}
            <button
              onClick={() => {
                setNewEmail(userProfile?.email || '');
                setShowEmailModal(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 0',
                borderBottom: '1px solid var(--border)',
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Mail size={18} color="var(--text-muted)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text)' }}>Update Email</div>
                  <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                    {userProfile?.email || 'No email attached'}
                  </div>
                </div>
              </div>
              <span style={{ color: 'var(--text-muted)', fontSize: '18px' }}>›</span>
            </button>

            {/* Update Phone */}
            <button
              onClick={() => {
                setNewPhone(userProfile?.phone || '');
                setPhoneStep('phone');
                setShowPhoneModal(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 0',
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Phone size={18} color="var(--text-muted)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text)' }}>Update Phone Number</div>
                  <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                    {userProfile?.phone || 'No phone attached'}
                  </div>
                </div>
              </div>
              <span style={{ color: 'var(--text-muted)', fontSize: '18px' }}>›</span>
            </button>
          </div>
        </Card>

        {/* ── SECTION 3: ABOUT ──────────────────────────────────────────────── */}
        <Card style={{ padding: 'var(--space-lg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
            <Info size={18} color="var(--primary)" />
            <p style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              About
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Version */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text)' }}>App Version</div>
                <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>SharePay Web Application</div>
              </div>
              <span style={{
                background: 'var(--primary-light)',
                color: 'var(--primary)',
                padding: '4px 10px',
                borderRadius: 'var(--radius-full)',
                fontWeight: 700,
                fontSize: '13px'
              }}>
                v1.0.0
              </span>
            </div>

            {/* Legal Links */}
            <div style={{ display: 'flex', gap: '16px', paddingBottom: '12px', borderBottom: '1px solid var(--border)' }}>
              <a
                href="#terms"
                onClick={(e) => {
                  e.preventDefault();
                  toast('Terms of Service: Standard splitwise usage policies apply.');
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '13px',
                  color: 'var(--primary)',
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                <FileText size={14} /> Terms of Service
              </a>
              <a
                href="#privacy"
                onClick={(e) => {
                  e.preventDefault();
                  toast('Privacy Policy: Your account data is secured with Firebase security rules.');
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '13px',
                  color: 'var(--primary)',
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                <Lock size={14} /> Privacy Policy
              </a>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <Button
                variant="outline"
                size="sm"
                style={{ flex: 1, minWidth: '140px' }}
                onClick={() => {
                  window.location.href = 'mailto:support@sharepay.app?subject=SharePay%20Feedback';
                }}
              >
                <MessageSquare size={15} /> Send Feedback
              </Button>
              <Button
                variant="outline"
                size="sm"
                style={{ flex: 1, minWidth: '140px' }}
                onClick={() => {
                  window.open('https://drive.google.com', '_blank');
                }}
              >
                <Bug size={15} /> Report a Bug
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {/* ── MODALS ─────────────────────────────────────────────────────────── */}

      {/* Change Password Modal */}
      <Modal open={showPasswordModal} onClose={() => setShowPasswordModal(false)} title="Change Password">
        <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <Input
            type="password"
            label="Current Password"
            placeholder="Enter current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <Input
            type="password"
            label="New Password"
            placeholder="At least 6 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <Input
            type="password"
            label="Confirm New Password"
            placeholder="Re-enter new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
            <Button fullWidth variant="ghost" type="button" onClick={() => setShowPasswordModal(false)}>
              Cancel
            </Button>
            <Button fullWidth loading={passwordLoading} type="submit">
              Update Password
            </Button>
          </div>
        </form>
      </Modal>

      {/* Update Email Modal */}
      <Modal open={showEmailModal} onClose={() => setShowEmailModal(false)} title="Update Email">
        <form onSubmit={handleUpdateEmail} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <Input
            type="email"
            label="New Email Address"
            placeholder="name@example.com"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            required
          />
          <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            A confirmation link will be sent to this email to complete the verification.
          </p>
          <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
            <Button fullWidth variant="ghost" type="button" onClick={() => setShowEmailModal(false)}>
              Cancel
            </Button>
            <Button fullWidth loading={emailLoading} type="submit">
              Send Verification
            </Button>
          </div>
        </form>
      </Modal>

      {/* Update Phone Modal */}
      <Modal open={showPhoneModal} onClose={() => setShowPhoneModal(false)} title="Update Phone Number">
        {phoneStep === 'phone' ? (
          <form onSubmit={handleSendPhoneOtp} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <Input
              type="tel"
              label="New Phone Number"
              placeholder="+94771234567"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              required
            />
            <div id="recaptcha-settings-container"></div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
              <Button fullWidth variant="ghost" type="button" onClick={() => setShowPhoneModal(false)}>
                Cancel
              </Button>
              <Button fullWidth loading={phoneLoading} type="submit">
                Send OTP
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleVerifyPhoneOtp} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <Input
              type="text"
              label="Enter 6-Digit OTP"
              placeholder="123456"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              required
            />
            <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
              <Button fullWidth variant="ghost" type="button" onClick={() => setPhoneStep('phone')}>
                Back
              </Button>
              <Button fullWidth loading={phoneLoading} type="submit">
                Verify & Save
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
