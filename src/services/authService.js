// src/services/authService.js
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  PhoneAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithCredential,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail as firebaseSendPasswordResetEmail,
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';

// ─── Email/Password Auth ────────────────────────────────────────────────────

export const registerWithEmail = async ({ name, email, password, phone }) => {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: name });
  await createUserDocument(cred.user, { name, email, phone, profileComplete: true });
  return cred.user;
};

export const loginWithEmail = async ({ email, password }) => {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
};

// Aliases for consistency with auth components
export const signUpWithEmail = async (email, password, name) => {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: name });
  await createUserDocument(cred.user, { name, email, profileComplete: true });
  return cred.user;
};

export const signInWithEmail = async (email, password) => {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
};

// ─── Phone Auth ─────────────────────────────────────────────────────────────

export const setupRecaptcha = (containerId) => {
  if (window.recaptchaVerifier) {
    window.recaptchaVerifier.clear();
  }
  window.recaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
    callback: () => {},
  });
  return window.recaptchaVerifier;
};

export const sendOtp = async (phoneNumber) => {
  const appVerifier = window.recaptchaVerifier;
  const confirmationResult = await signInWithPhoneNumber(auth, phoneNumber, appVerifier);
  window.confirmationResult = confirmationResult;
  return confirmationResult;
};

export const verifyOtp = async (otp) => {
  const result = await window.confirmationResult.confirm(otp);
  const user = result.user;
  const userDoc = await getDoc(doc(db, 'users', user.uid));
  if (!userDoc.exists()) {
    await createUserDocument(user, {
      name: user.displayName || 'User',
      phone: user.phoneNumber,
    });
  }
  return user;
};

// ─── Google Sign-In ─────────────────────────────────────────────────────────

export const signInWithGoogle = async () => {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  const result = await signInWithPopup(auth, provider);
  const user = result.user;
  
  // Create or update user document
  const userDoc = await getDoc(doc(db, 'users', user.uid));
  if (!userDoc.exists()) {
    await createUserDocument(user, {
      name: user.displayName || 'User',
      email: user.email,
      photoURL: user.photoURL,
    });
  }
  
  return user;
};

export const signInWithApple = async () => {
  const provider = new OAuthProvider('apple.com');
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  const result = await signInWithPopup(auth, provider);
  const user = result.user;

  const userDoc = await getDoc(doc(db, 'users', user.uid));
  if (!userDoc.exists()) {
    await createUserDocument(user, {
      name: user.displayName || user.email || 'Apple User',
      email: user.email,
      photoURL: user.photoURL,
    });
  }

  return user;
};

// ─── Sign Out ────────────────────────────────────────────────────────────────

export const logOut = () => signOut(auth);

// ─── Password Reset ──────────────────────────────────────────────────────────

export const sendPasswordResetEmail = async (email) => {
  await firebaseSendPasswordResetEmail(auth, email);
};

// ─── User Document ───────────────────────────────────────────────────────────

export const createUserDocument = async (user, extra = {}) => {
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  const name = extra.name || user.displayName || 'User';
  const email = extra.email || user.email || null;
  const phone = extra.phone || user.phoneNumber || null;
  const photoURL = extra.photoURL || user.photoURL || null;

  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      name,
      nameLower: name.trim().toLowerCase(),
      email,
      emailLower: email ? email.trim().toLowerCase() : null,
      phone,
      phoneNormalized: phone ? phone.replace(/[^\d+]/g, '') : null,
      photoURL,
      avatarColor: generateAvatarColor(),
      profileComplete: extra.profileComplete !== undefined ? extra.profileComplete : false,
      totalOwed: 0,
      totalOwes: 0,
      settings: {
        preferences: {
          theme: 'light',
          currency: 'LKR',
        },
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
};

const generateAvatarColor = () => {
  const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F'];
  return colors[Math.floor(Math.random() * colors.length)];
};
