import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Input } from '../common/UI';
import { updateUserProfile } from '../../services/userService';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';

export const ProfileCompletionModal = ({ currentUser, userProfile, onComplete }) => {
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: userProfile?.name || currentUser?.displayName || '',
    phone: userProfile?.phone || '',
  });
  const [errors, setErrors] = useState({});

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
      // Update user profile
      await updateUserProfile(currentUser.uid, {
        name: form.name.trim(),
        phone: form.phone.trim(),
      });

      // Mark profile as complete
      const userRef = doc(db, 'users', currentUser.uid);
      await updateDoc(userRef, { profileComplete: true });

      toast.success('Profile completed!');
      if (onComplete) onComplete();
    } catch (err) {
      console.error('Error completing profile:', err);
      toast.error('Failed to complete profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
      zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center',
      backdropFilter: 'blur(4px)',
      padding: '16px',
    }}>
      <div style={{
        background: 'var(--bg)',
        borderRadius: '16px',
        padding: '32px 24px',
        maxWidth: '400px',
        width: '100%',
        textAlign: 'center',
      }}>
        <h2 style={{
          fontSize: '24px',
          fontWeight: '700',
          marginBottom: '8px',
          color: 'var(--text)',
        }}>
          Complete Your Profile
        </h2>
        <p style={{
          fontSize: '14px',
          color: 'var(--text-muted)',
          marginBottom: '24px',
        }}>
          Please provide your details to continue
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <Input
            label="Username"
            type="text"
            placeholder="Enter your username"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={errors.name}
          />

          <Input
            label="Phone Number"
            type="tel"
            placeholder="+94 77 123 4567"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            error={errors.phone}
          />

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
