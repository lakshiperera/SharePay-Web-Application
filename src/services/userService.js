// src/services/userService.js
import {
  doc, getDoc, updateDoc, collection,
  query, where, getDocs, serverTimestamp, writeBatch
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

  const normalizedQuery = query(collection(db, 'users'), where('emailLower', '==', emailLower));
  let snap = await getDocs(normalizedQuery);
  if (!snap.empty) {
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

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

  const q = query(
    collection(db, 'users'),
    where('nameLower', '>=', nameLower),
    where('nameLower', '<=', `${nameLower}\uf8ff`),
  );
  let snap = await getDocs(q);
  if (!snap.empty) {
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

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
  if (data.phone) {
    updateData.phoneNormalized = normalizePhone(data.phone);
  }

  await updateDoc(doc(db, 'users', uid), updateData);
};

/**
 * Update a specific user settings preference field.
 * Uses dot-notation so existing sibling fields are preserved.
 * e.g. updateUserSettings(uid, 'theme', 'dark')
 */
export const updateUserSettings = async (uid, key, value) => {
  await updateDoc(doc(db, 'users', uid), {
    [`settings.preferences.${key}`]: value,
    updatedAt: serverTimestamp(),
  });
};


export const linkGhostAccount = async (ghostId, newUid) => {
  try {
    const batch = writeBatch(db);
    
    // Update groups where memberIds contains ghostId
    const groupsQuery = query(collection(db, 'groups'), where('memberIds', 'array-contains', ghostId));
    const groupsSnap = await getDocs(groupsQuery);
    groupsSnap.forEach(groupDoc => {
      const data = groupDoc.data();
      const newMembers = data.memberIds.filter(id => id !== ghostId);
      if (!newMembers.includes(newUid)) {
        newMembers.push(newUid);
      }
      batch.update(groupDoc.ref, { memberIds: newMembers });
    });

    // Update expenses where participantIds contains ghostId
    const expensesQuery = query(collection(db, 'expenses'), where('participantIds', 'array-contains', ghostId));
    const expensesSnap = await getDocs(expensesQuery);
    expensesSnap.forEach(expDoc => {
      const data = expDoc.data();
      const updates = {};
      
      if (data.participantIds) {
        const newParticipants = data.participantIds.filter(id => id !== ghostId);
        if (!newParticipants.includes(newUid)) {
          newParticipants.push(newUid);
        }
        updates.participantIds = newParticipants;
      }
      
      if (data.paidBy === ghostId) {
        updates.paidBy = newUid;
      }
      
      if (data.splits && data.splits[ghostId] !== undefined) {
        const newSplits = { ...data.splits };
        newSplits[newUid] = newSplits[ghostId];
        delete newSplits[ghostId];
        updates.splits = newSplits;
      }
      
      if (Object.keys(updates).length > 0) {
        batch.update(expDoc.ref, updates);
      }
    });

    await batch.commit();
  } catch (err) {
    console.error('Error linking ghost account:', err);
  }
};
