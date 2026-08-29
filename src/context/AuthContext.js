// src/context/AuthContext.js
import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../services/firebase';
import { getUserById } from '../services/userService';
import { logOut as firebaseLogOut } from '../services/authService';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          const profile = await getUserById(user.uid);
          setUserProfile(profile);
        } catch (e) {
          setUserProfile(null);
        }
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const refreshProfile = async () => {
    if (currentUser) {
      try {
        const profile = await getUserById(currentUser.uid);
        setUserProfile(profile);
      } catch (e) {
        // silent
      }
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

  return (
    <AuthContext.Provider value={{ currentUser, userProfile, loading, refreshProfile, logOut, signIn, signUp }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
