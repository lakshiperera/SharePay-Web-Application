// src/context/AuthContext.js
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../services/firebase';
import { getUserById, updateUserProfile } from '../services/userService';
import {
  logOut as firebaseLogOut,
  sendVerificationEmail as authSendVerificationEmail,
  reloadCurrentUser as authReloadCurrentUser,
} from '../services/authService';
import { formatCurrency as formatCurrencyUtil, getCurrencySymbol } from '../utils/balanceCalculator';

const AuthContext = createContext(null);

/** Apply theme attribute + persist to localStorage. Called on load and on change. */
export const applyTheme = (theme) => {
  document.documentElement.setAttribute('data-theme', theme || 'light');
  localStorage.setItem('sharepay_theme', theme || 'light');
};

// ── Instant theme boot: read localStorage before any React renders ──────────
(function bootTheme() {
  const saved = localStorage.getItem('sharepay_theme');
  if (saved) document.documentElement.setAttribute('data-theme', saved);
})();

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const syncUserProfile = useCallback(async (user) => {
    if (!user) {
      setUserProfile(null);
      return;
    }
    try {
      let profile = await getUserById(user.uid);

      // If user's email in Auth has updated (e.g., verified new email) and differs from Firestore
      if (user.email && profile && profile.email !== user.email) {
        await updateUserProfile(user.uid, { email: user.email });
        profile = { ...profile, email: user.email };
      }

      setUserProfile(profile);

      // Sync theme from Firestore; update localStorage if they differ
      const firestoreTheme = profile?.settings?.preferences?.theme;
      if (firestoreTheme) {
        const localTheme = localStorage.getItem('sharepay_theme');
        if (localTheme !== firestoreTheme) {
          applyTheme(firestoreTheme);
        }
      }
      // Sync currency to localStorage for instant fallback
      const firestoreCurrency = profile?.settings?.preferences?.currency;
      if (firestoreCurrency) {
        localStorage.setItem('sharepay_currency', firestoreCurrency);
      }
    } catch (e) {
      console.error('Error loading user profile:', e);
      setUserProfile(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        await syncUserProfile(user);
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, [syncUserProfile]);

  const refreshProfile = async () => {
    if (auth.currentUser) {
      await syncUserProfile(auth.currentUser);
    }
  };

  const reloadUser = async () => {
    if (auth.currentUser) {
      const refreshedUser = await authReloadCurrentUser(auth.currentUser);
      setCurrentUser(refreshedUser ? { ...refreshedUser } : auth.currentUser);
      await syncUserProfile(auth.currentUser);
      return auth.currentUser;
    }
    return null;
  };

  const sendVerification = async () => {
    if (auth.currentUser) {
      await authSendVerificationEmail(auth.currentUser);
    }
  };

  const logOut = async () => {
    await firebaseLogOut();
    setCurrentUser(null);
    setUserProfile(null);
  };

  // signIn / signUp are kept for backward compat — they just refresh the profile
  const signIn = async () => { await refreshProfile(); };
  const signUp = async () => { await refreshProfile(); };

  const currency = userProfile?.settings?.preferences?.currency || localStorage.getItem('sharepay_currency') || 'LKR';
  const currencySymbol = getCurrencySymbol(currency);
  const formatCurrency = (amount, overrideCurrency) => formatCurrencyUtil(amount, overrideCurrency || currency);
  const emailVerified = currentUser?.emailVerified ?? false;
  const isEmailVerified = !!currentUser?.emailVerified;

  return (
    <AuthContext.Provider value={{
      currentUser,
      userProfile,
      loading,
      emailVerified,
      isEmailVerified,
      reloadUser,
      sendVerification,
      refreshProfile,
      logOut,
      signIn,
      signUp,
      currency,
      currencySymbol,
      formatCurrency,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
