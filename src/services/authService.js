// src/services/authService.js
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail as firebaseSendPasswordResetEmail,
  sendEmailVerification as firebaseSendEmailVerification,
  verifyBeforeUpdateEmail as firebaseVerifyBeforeUpdateEmail,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reload as firebaseReload,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';

// ─── Email/Password Auth ────────────────────────────────────────────────────

export const registerWithEmail = async ({ name, email, password, phone }) => {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: name });
  await createUserDocument(cred.user, { name, email, phone, profileComplete: true });
  // Send email verification link
  try {
    await firebaseSendEmailVerification(cred.user);
  } catch (err) {
    console.warn('Failed to send verification email on registration:', err);
  }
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
  // Send email verification link
  try {
    await firebaseSendEmailVerification(cred.user);
  } catch (err) {
    console.warn('Failed to send verification email on sign up:', err);
  }
  return cred.user;
};

export const signInWithEmail = async (email, password) => {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
};

// ─── Email Verification ─────────────────────────────────────────────────────

export const sendVerificationEmail = async (user = auth.currentUser) => {
  if (!user) throw new Error('No user is currently signed in');
  await firebaseSendEmailVerification(user);
};

export const reloadCurrentUser = async (user = auth.currentUser) => {
  if (!user) return null;
  await firebaseReload(user);
  return auth.currentUser;
};

// ─── Update Email Verification ──────────────────────────────────────────────

export const updateUserEmail = async (newEmail, currentPassword = null) => {
  const user = auth.currentUser;
  if (!user) throw new Error('No user is currently signed in');

  const trimmedEmail = newEmail.trim();

  // If the user has password provider and entered currentPassword, reauthenticate first
  if (currentPassword && user.email) {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
  }

  // Sends verification email to the new email address before updating
  await firebaseVerifyBeforeUpdateEmail(user, trimmedEmail);
  return true;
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
  if (!email || !email.trim()) throw new Error('Please enter a valid email address');
  await firebaseSendPasswordResetEmail(auth, email.trim());
};

export const resetPassword = async (email) => {
  if (!email || !email.trim()) throw new Error('Please enter a valid email address');
  await firebaseSendPasswordResetEmail(auth, email.trim());
};

export const confirmResetPassword = async (oobCode, newPassword) => {
  if (!oobCode) throw new Error('Invalid or expired reset code');
  if (!newPassword || newPassword.length < 6) throw new Error('Password must be at least 6 characters');
  await confirmPasswordReset(auth, oobCode, newPassword);
};

export const verifyResetCode = async (oobCode) => {
  if (!oobCode) throw new Error('Invalid or expired reset code');
  return await verifyPasswordResetCode(auth, oobCode);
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
