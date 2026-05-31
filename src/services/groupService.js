// src/services/groupService.js
import {
  collection, doc, addDoc, getDoc, getDocs, updateDoc, deleteDoc,
  query, where, arrayUnion, arrayRemove, serverTimestamp, orderBy,
} from 'firebase/firestore';
import { db } from './firebase';

// ─── Create Group ────────────────────────────────────────────────────────────
export const createGroup = async ({ name, description, type, memberIds, createdBy, avatarColor }) => {
  // IMPORTANT: Always include createdBy in memberIds.
  // Firestore rules require request.auth.uid to be in memberIds for group creation.
  // Using Set to prevent duplicates if createdBy is already in memberIds.
  const uniqueMemberIds = [...new Set([createdBy, ...(memberIds || [])])];
  
  const groupRef = await addDoc(collection(db, 'groups'), {
    name,
    description: description || '',
    type, // 'trip', 'home', 'apartment', 'hostel', 'work', 'dining', 'event', 'other'
    avatarColor: avatarColor || '#FF6B6B',
    memberIds: uniqueMemberIds,  // Includes creator + additional members
    createdBy,
    totalExpenses: 0,
    isArchived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return groupRef.id;
};

// ─── Get Group ───────────────────────────────────────────────────────────────
export const getGroup = async (groupId) => {
  const snap = await getDoc(doc(db, 'groups', groupId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

// ─── Get User's Groups ───────────────────────────────────────────────────────
export const getUserGroups = async (uid) => {
  const q = query(
    collection(db, 'groups'),
    where('memberIds', 'array-contains', uid),
    where('isArchived', '==', false)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

// ─── Update Group ─────────────────────────────────────────────────────────────
export const updateGroup = async (groupId, data) => {
  await updateDoc(doc(db, 'groups', groupId), {
    ...data,
    updatedAt: serverTimestamp(),
  });
};

// ─── Add Member ───────────────────────────────────────────────────────────────
export const addMemberToGroup = async (groupId, uid) => {
  await updateDoc(doc(db, 'groups', groupId), {
    memberIds: arrayUnion(uid),
    updatedAt: serverTimestamp(),
  });
};

// ─── Remove Member ────────────────────────────────────────────────────────────
export const removeMemberFromGroup = async (groupId, uid) => {
  await updateDoc(doc(db, 'groups', groupId), {
    memberIds: arrayRemove(uid),
    updatedAt: serverTimestamp(),
  });
};

// ─── Archive Group ────────────────────────────────────────────────────────────
export const archiveGroup = async (groupId) => {
  await updateDoc(doc(db, 'groups', groupId), {
    isArchived: true,
    updatedAt: serverTimestamp(),
  });
};

// ─── Get Group Expenses ───────────────────────────────────────────────────────
export const getGroupExpenses = async (groupId) => {
  const q = query(
    collection(db, 'expenses'),
    where('groupId', '==', groupId),
    where('isDeleted', '==', false),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};
