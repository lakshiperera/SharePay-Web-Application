// src/services/userService.js
import {
  doc, getDoc, updateDoc, collection,
  query, where, getDocs, orderBy, serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';

const normalizeEmail = (value) => {
  return value ? value.trim().toLowerCase() : null;
};

const normalizeName = (value) => {
  return value ? value.trim().toLowerCase() : null;
};

const normalizePhone = (value) => {
  return value ? value.replace(/[^\d+]/g, '') : null;
};

export const getUserById = async (uid) => {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

export const getUsersByIds = async (uids) => {
  if (!uids || uids.length === 0) return [];
  const users = await Promise.all(uids.map(uid => getUserById(uid)));
  return users.filter(Boolean);
};

export const searchUsersByEmail = async (email) => {
  const emailLower = normalizeEmail(email);
  if (!emailLower) return [];

  // Search normalized email first for case-insensitive matching.
  const normalizedQuery = query(collection(db, 'users'), where('emailLower', '==', emailLower));
  let snap = await getDocs(normalizedQuery);
  if (!snap.empty) {
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  // Fallback to raw email field for older documents without normalized metadata.
  const fallbackQuery = query(collection(db, 'users'), where('email', '==', email.trim()));
  snap = await getDocs(fallbackQuery);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const searchUsersByPhone = async (phone) => {
  const phoneNormalized = normalizePhone(phone);
  if (!phoneNormalized) return [];

  const q = query(collection(db, 'users'), where('phoneNormalized', '==', phoneNormalized));
  let snap = await getDocs(q);
  if (!snap.empty) {
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  const fallbackQuery = query(collection(db, 'users'), where('phone', '==', phoneNormalized));
  snap = await getDocs(fallbackQuery);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const searchUsersByName = async (name) => {
  const nameLower = normalizeName(name);
  if (!nameLower) return [];

  // Use a case-insensitive prefix search over normalized name metadata.
  // Note: Removed orderBy to avoid requiring composite indexes.
  const q = query(
    collection(db, 'users'),
    where('nameLower', '>=', nameLower),
    where('nameLower', '<=', `${nameLower}\uf8ff`),
  );
  let snap = await getDocs(q);
  if (!snap.empty) {
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  // Fallback: exact raw name match for legacy records.
  const fallbackQuery = query(collection(db, 'users'), where('name', '==', name.trim()));
  snap = await getDocs(fallbackQuery);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const searchUsersByQuery = async (queryText) => {
  const term = queryText.trim();
  if (!term) return [];

  if (term.includes('@')) {
    return searchUsersByEmail(term);
  }

  if (/^[+]?[\d\s-]+$/.test(term)) {
    return searchUsersByPhone(term);
  }

  return searchUsersByName(term);
};

export const updateUserProfile = async (uid, data) => {
  const updateData = {
    ...data,
    updatedAt: serverTimestamp(),
  };

  if (data.name) {
    updateData.nameLower = normalizeName(data.name);
  }
  if (data.email) {
    updateData.emailLower = normalizeEmail(data.email);
  }
  if ('phone' in data) {
    updateData.phone = data.phone ? data.phone.trim() : '';
    updateData.phoneNormalized = data.phone ? normalizePhone(data.phone) : null;
  }

  await updateDoc(doc(db, 'users', uid), updateData);
};
