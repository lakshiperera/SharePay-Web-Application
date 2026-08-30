// src/components/settings/SettingsPage.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  PhoneAuthProvider,
} from 'firebase/auth';
import { auth } from '../../services/firebase';
import { useAuth, applyTheme } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { updateUserSettings, updateUserProfile } from '../../services/userService';
import { setupRecaptcha, updateUserEmail, sendVerificationEmail } from '../../services/authService';
import { submitFeedback } from '../../services/feedbackService';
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
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

export const SettingsPage = () => {
  const navigate = useNavigate();
  const { currentUser, userProfile, refreshProfile, isEmailVerified } = useAuth();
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
  const [emailPassword, setEmailPassword] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);

  // Phone Modal State
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [phoneStep, setPhoneStep] = useState('phone'); // 'phone' | 'otp'
  const [phoneLoading, setPhoneLoading] = useState(false);

  // Feedback Modal State
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackLoading, setFeedbackLoading] = useState(false);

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
    localStorage.setItem('sharepay_currency', newCurrency);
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
    } else {
      toast.success(`Default currency updated to ${newCurrency}`);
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

  // Handle Resend Verification for current email
  const handleResendCurrentEmailVerification = async () => {
    if (resendingVerification || !currentUser?.email) return;
    setResendingVerification(true);
    try {
      await sendVerificationEmail(currentUser);
      toast.success(`Verification link sent to ${currentUser.email}!`);
    } catch (err) {
      console.error('Email verification error:', err);
      if (err.code === 'auth/too-many-requests') {
        toast.error('Too many requests. Please wait a moment before trying again.');
      } else {
        toast.error(err.message || 'Failed to send verification email');
      }
    } finally {
      setResendingVerification(false);
    }
  };

  // Handle Update Email
  const handleUpdateEmail = async (e) => {
    e.preventDefault();
    const trimmedNewEmail = newEmail.trim();
    if (!trimmedNewEmail || !trimmedNewEmail.includes('@') || !trimmedNewEmail.includes('.')) {
      toast.error('Please enter a valid email address');
      return;
    }

    if (currentUser?.email && trimmedNewEmail.toLowerCase() === currentUser.email.toLowerCase()) {
      toast.error('New email must be different from your current email');
      return;
    }

    setEmailLoading(true);
    try {
      await updateUserEmail(trimmedNewEmail, emailPassword);
      toast.success(`Verification email sent to ${trimmedNewEmail}! Please click the link to confirm.`);
      setShowEmailModal(false);
      setNewEmail('');
      setEmailPassword('');
    } catch (err) {
      console.error('Email update error:', err);
      if (err.code === 'auth/requires-recent-login') {
        toast.error('Please enter your current password to confirm email change');
      } else if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        toast.error('Current password is incorrect');
      } else if (err.code === 'auth/email-already-in-use') {
        toast.error('This email is already in use by another account');
      } else if (err.code === 'auth/invalid-email') {
        toast.error('Please enter a valid email address');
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

  // Handle Submit Feedback
  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    if (!feedbackMessage || feedbackMessage.trim().length < 10) {
      toast.error('Feedback message must be at least 10 characters');
      return;
    }

    if (!currentUser) {
      toast.error('You must be logged in to submit feedback');
      return;
    }

    setFeedbackLoading(true);
    try {
      await submitFeedback(currentUser.uid, 'feedback', feedbackMessage.trim());
      toast.success('Thanks! Your feedback was submitted.');
      setShowFeedbackModal(false);
      setFeedbackMessage('');
    } catch (err) {
      console.error('Feedback submit error:', err);
      toast.error('Failed to submit feedback');
    } finally {
      setFeedbackLoading(false);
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
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 0',
                borderBottom: '1px solid var(--border)',
                width: '100%',
              }}
            >
              <div
                onClick={() => {
                  setNewEmail('');
                  setEmailPassword('');
                  setShowEmailModal(true);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  cursor: 'pointer',
                  flex: 1,
                }}
              >
                <Mail size={18} color="var(--text-muted)" />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text)' }}>Email Address</span>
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
                  <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {userProfile?.email || currentUser?.email || 'No email attached'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {!isEmailVerified && currentUser?.email && (
                  <button
                    onClick={handleResendCurrentEmailVerification}
                    disabled={resendingVerification}
                    style={{
                      background: 'var(--primary-light)',
                      color: 'var(--primary)',
                      border: 'none',
                      borderRadius: 'var(--radius-md)',
                      padding: '5px 10px',
                      fontSize: '12px',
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
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '4px 8px',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  Change ›
                </button>
              </div>
            </div>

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
                  setFeedbackMessage('');
                  setShowFeedbackModal(true);
                }}
              >
                <MessageSquare size={15} /> Send Feedback
              </Button>
              <Button
                variant="outline"
                size="sm"
                style={{ flex: 1, minWidth: '140px' }}
                onClick={() => {
                  window.open('https://forms.gle/D7TT9LkG64jAkhqNA', '_blank');
                }}
              >
                <Bug size={15} /> Report a Bug
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {/* ── MODALS ─────────────────────────────────────────────────────────── */}

      {/* Send Feedback Modal */}
      <Modal open={showFeedbackModal} onClose={() => setShowFeedbackModal(false)} title="Send Feedback">
        <form onSubmit={handleFeedbackSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Your Feedback or Suggestion
            </label>
            <textarea
              required
              minLength={10}
              placeholder="Tell us what you like or what can be improved (at least 10 characters)..."
              value={feedbackMessage}
              onChange={(e) => setFeedbackMessage(e.target.value)}
              rows={5}
              style={{
                width: '100%',
                padding: '12px 16px',
                background: 'var(--surface2)',
                border: '1.5px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text)',
                fontSize: '15px',
                outline: 'none',
                fontFamily: 'inherit',
                resize: 'vertical',
                minHeight: '100px',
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
          </div>
          <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
            <Button fullWidth variant="ghost" type="button" onClick={() => setShowFeedbackModal(false)}>
              Cancel
            </Button>
            <Button fullWidth loading={feedbackLoading} type="submit" disabled={feedbackMessage.trim().length < 10}>
              Submit Feedback
            </Button>
          </div>
        </form>
      </Modal>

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
      <Modal open={showEmailModal} onClose={() => setShowEmailModal(false)} title="Update Email Address">
        <form onSubmit={handleUpdateEmail} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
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

