// src/services/inviteService.js
import {
  collection,
  doc,
  addDoc,
  getDoc,
  updateDoc,
  arrayUnion,
  serverTimestamp,
  query,
  where,
  getDocs,
  orderBy,
  limit,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';

/**
 * Create an invite token for a group
 * @param {string} groupId - The group ID
 * @param {string} groupName - The group name
 * @param {string} createdBy - The user ID who created the invite
 * @returns {Promise<string>} The invite link
 */
export const createGroupInvite = async (groupId, groupName, createdBy) => {
  try {
    const docRef = await addDoc(collection(db, 'invites'), {
      groupId,
      groupName,
      createdBy,
      createdAt: serverTimestamp(),
      active: true,
    });
    const inviteLink = `${window.location.origin}/invite/${docRef.id}`;
    return inviteLink;
  } catch (err) {
    console.error('Error creating group invite:', err);
    throw err;
  }
};

/**
 * Get invite details by token
 * @param {string} token - The invite token (document ID)
 * @returns {Promise<Object|null>} The invite data or null if invalid/inactive
 */
export const getInviteByToken = async (token) => {
  try {
    const docSnap = await getDoc(doc(db, 'invites', token));
    if (!docSnap.exists()) {
      return null;
    }
    const data = docSnap.data();
    if (!data.active) {
      return null;
    }
    return {
      id: docSnap.id,
      ...data,
    };
  } catch (err) {
    console.error('Error getting invite:', err);
    return null;
  }
};

/**
 * Add user to group via invite token
 * @param {string} token - The invite token
 * @param {string} uid - The user ID
 * @param {string} displayName - The user's display name
 * @returns {Promise<Object>} The invite data
 */
export const joinGroupViaInvite = async (token, uid, displayName) => {
  try {
    const invite = await getInviteByToken(token);
    if (!invite) {
      throw new Error('Invalid or expired invite link');
    }

    // Read groupId before awaits
    const groupId = invite.groupId;

    // Use batched write for consistency
    const batch = writeBatch(db);
    
    // Add user to group memberIds
    batch.update(doc(db, 'groups', groupId), {
      memberIds: arrayUnion(uid),
    });
    
    // Mark invite as used (optional - uncomment if needed)
    // batch.update(doc(db, 'invites', token), {
    //   usedBy: arrayUnion(uid),
    // });

    await batch.commit();

    return { groupId };
  } catch (err) {
    console.error('Error joining group via invite:', err);
    throw err;
  }
};

/**
 * Get invite link for a group (if one exists)
 * @param {string} groupId - The group ID
 * @returns {Promise<string|null>} The invite link or null
 */
export const getGroupInviteLink = async (groupId) => {
  try {
    const invitesQuery = query(
      collection(db, 'invites'),
      where('groupId', '==', groupId),
      where('active', '==', true),
      orderBy('createdAt', 'desc'),
      limit(1)
    );
    const querySnapshot = await getDocs(invitesQuery);
    if (querySnapshot.empty) {
      return null;
    }
    const inviteDoc = querySnapshot.docs[0];
    return `${window.location.origin}/invite/${inviteDoc.id}`;
  } catch (err) {
    console.error('Error getting group invite link:', err);
    return null;
  }
};
