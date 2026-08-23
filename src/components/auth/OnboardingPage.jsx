import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Input } from '../common/UI';
import { useAuth } from '../../context/AuthContext';
import { updateUserProfile, linkGhostAccount } from '../../services/userService';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';

export const OnboardingPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const inviteToken = searchParams.get('invite');
  const { currentUser, userProfile, refreshProfile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: userProfile?.name || currentUser?.displayName || '',
    phone: userProfile?.phone || '',
  });
  const [errors, setErrors] = useState({});

  // Redirect if profile already complete — must be before any early returns
  useEffect(() => {
    if (userProfile?.profileComplete) {
      if (inviteToken) {
        navigate(`/invite/${inviteToken}`);
      } else {
        navigate('/dashboard');
      }
    }
    if (!currentUser) {
      navigate('/');
    }
  }, [userProfile, currentUser, navigate, inviteToken]);

  if (!currentUser) {
    return null;
  }

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Username is required';
    if (!form.phone.trim()) e.phone = 'Phone number is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      await updateUserProfile(currentUser.uid, {
        name: form.name.trim(),
        phone: form.phone.trim(),
      });
      
      // Mark profile as complete
      const userRef = doc(db, 'users', currentUser.uid);
      await updateDoc(userRef, { profileComplete: true });
      
      await refreshProfile();
      
      // Check and link ghost account if present in sessionStorage
      const storedGhostId = sessionStorage.getItem('ghostId');
      if (storedGhostId) {
        await linkGhostAccount(storedGhostId, currentUser.uid);
        sessionStorage.removeItem('ghostId');
      }

      toast.success('Profile complete!');
      if (inviteToken) {
        navigate(`/invite/${inviteToken}`);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      console.error('Error updating profile:', err);
      toast.error('Failed to complete setup');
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
            alt="SharePay"
            style={{
             height: '200px',
             margin: '0 auto 8px',
            display: 'block',
              
            }}
          />
          <p style={{
            fontSize: '14px',
            color: 'var(--text-muted)',
            textAlign: 'center',
          }}>
            
          </p>
        </div>

        {/* Heading */}
        <h1 style={{
          fontSize: '24px',
          fontWeight: '700',
          marginBottom: '6px',
          color: 'var(--text)',
          textAlign: 'center',
        }}>
          Complete Your Profile
        </h1>
        <p style={{
          fontSize: '14px',
          color: 'var(--text-muted)',
          marginBottom: '32px',
          textAlign: 'center',
        }}>
        
        </p>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Username Input */}
          <Input
            label="Username"
            type="text"
            placeholder="Enter your username"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={errors.name}
          />

          {/* Phone Input */}
          <Input
            label="Phone Number"
            type="tel"
            placeholder="+94 77 123 4567"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            error={errors.phone}
          />

          {/* Submit Button */}
          <Button
            fullWidth
            loading={loading}
            type="submit"
            style={{ marginTop: '8px' }}
          >
            Complete Setup
          </Button>
        </form>
      </div>
    </div>
  );
};
