// src/services/remainingBalanceService.js
import {
  collection, doc, addDoc, getDocs, updateDoc, query, where,
  serverTimestamp, writeBatch, Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';

/**
 * Create a remaining balance record when a user overpays
 * @param {string} fromUid - User who overpaid
 * @param {string} toUid - User who will benefit from overpayment
 * @param {number} amount - Overpayment amount (positive)
 * @param {string|null} groupId - Group ID if applicable
 * @returns {Promise<string>} Document ID
 */
export const createRemainingBalance = async (fromUid, toUid, amount, groupId = null) => {
  if (amount <= 0.01) throw new Error('Amount must be greater than 0.01');

  try {
    const docRef = await addDoc(collection(db, 'remainingBalances'), {
      fromUid,
      toUid,
      amount: parseFloat(amount.toFixed(2)),
      groupId: groupId || null,
      resolved: false,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    console.error('Error creating remaining balance:', err);
    throw err;
  }
};

/**
 * Get remaining balance between two users
 * @param {string} uid1 - First user ID
 * @param {string} uid2 - Second user ID
 * @returns {Promise<Object|null>} Remaining balance doc or null
 */
export const getRemainingBalance = async (uid1, uid2) => {
  // Check both directions
  const q1 = query(
    collection(db, 'remainingBalances'),
    where('fromUid', '==', uid1),
    where('toUid', '==', uid2),
    where('resolved', '==', false)
  );

  const q2 = query(
    collection(db, 'remainingBalances'),
    where('fromUid', '==', uid2),
    where('toUid', '==', uid1),
    where('resolved', '==', false)
  );

  const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);

  const doc1 = snap1.docs[0];
  const doc2 = snap2.docs[0];

  if (doc1) return { id: doc1.id, ...doc1.data(), direction: 'forward' };
  if (doc2) return { id: doc2.id, ...doc2.data(), direction: 'reverse' };
  return null;
};

/**
 * Apply remaining balance to a new expense
 * Deducts or adds the remaining balance from the new expense amount
 * @param {string} uid1 - User 1
 * @param {string} uid2 - User 2
 * @param {number} expenseAmount - New expense amount
 * @returns {Promise<{adjusted: number, remainingId: string|null, leftover: number}>}
 */
export const applyRemainingBalance = async (uid1, uid2, expenseAmount) => {
  const remaining = await getRemainingBalance(uid1, uid2);

  if (!remaining) {
    return { adjusted: expenseAmount, remainingId: null, leftover: 0 };
  }

  const rb = remaining.data || remaining;
  const consumed = Math.min(rb.amount, expenseAmount);
  const adjusted = expenseAmount - consumed;
  const leftover = rb.amount - consumed;

  return {
    adjusted: parseFloat(adjusted.toFixed(2)),
    remainingId: remaining.id,
    leftover: parseFloat(leftover.toFixed(2)),
  };
};

/**
 * Update remaining balance after it's partially or fully consumed
 * @param {string} docId - Document ID
 * @param {number} leftover - Leftover amount (0 if fully consumed)
 */
export const resolveRemainingBalance = async (docId, leftover) => {
  const docRef = doc(db, 'remainingBalances', docId);

  if (leftover <= 0.01) {
    // Fully consumed
    await updateDoc(docRef, {
      resolved: true,
      amount: 0,
      updatedAt: serverTimestamp(),
    });
  } else {
    // Partially consumed
    await updateDoc(docRef, {
      amount: parseFloat(leftover.toFixed(2)),
      updatedAt: serverTimestamp(),
    });
  }
};

/**
 * Get all remaining balances for a user
 * Returns both directions (money from user, money to user)
 * @param {string} uid - User ID
 * @returns {Promise<Array>} Array of remaining balance records
 */
export const getUserRemainingBalances = async (uid) => {
  const fromQ = query(
    collection(db, 'remainingBalances'),
    where('fromUid', '==', uid),
    where('resolved', '==', false)
  );

  const toQ = query(
    collection(db, 'remainingBalances'),
    where('toUid', '==', uid),
    where('resolved', '==', false)
  );

  const [fromSnap, toSnap] = await Promise.all([getDocs(fromQ), getDocs(toQ)]);

  return [
    ...fromSnap.docs.map(d => ({ id: d.id, ...d.data(), type: 'from' })),
    ...toSnap.docs.map(d => ({ id: d.id, ...d.data(), type: 'to' })),
  ];
};

/**
 * Get remaining balance amount between two users
 * Positive = uid1 has money from uid2
 * Negative = uid1 owes money to uid2
 * @param {string} uid1 - User 1
 * @param {string} uid2 - User 2
 * @returns {Promise<number>} Net remaining balance amount
 */
export const getRemainingBalanceAmount = async (uid1, uid2) => {
  const q1 = query(
    collection(db, 'remainingBalances'),
    where('fromUid', '==', uid1),
    where('toUid', '==', uid2),
    where('resolved', '==', false)
  );

  const q2 = query(
    collection(db, 'remainingBalances'),
    where('fromUid', '==', uid2),
    where('toUid', '==', uid1),
    where('resolved', '==', false)
  );

  const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);

  // Sum all documents where uid1 is fromUid (uid1 has money from uid2)
  const forward = snap1.docs.reduce((sum, doc) => sum + (doc.data().amount || 0), 0);
  
  // Sum all documents where uid2 is fromUid (uid1 owes money to uid2)
  const reverse = snap2.docs.reduce((sum, doc) => sum + (doc.data().amount || 0), 0);

  return parseFloat((forward - reverse).toFixed(2));
};

/**
 * Check if remaining balance can auto-settle a debt
 * Used during settlement when checking if overpayment can cover debt
 * @param {string} fromUid - User who is settling (should have remaining balance)
 * @param {string} toUid - User who is owed
 * @param {number} debtAmount - Amount owed
 * @returns {Promise<{autoSettled: boolean, leftover: number, docId: string|null}>}
 */
export const checkAndAutoSettle = async (fromUid, toUid, debtAmount) => {
  try {
    // Check if fromUid has remaining balance owed FROM toUid
    const q = query(
      collection(db, 'remainingBalances'),
      where('fromUid', '==', fromUid),
      where('toUid', '==', toUid),
      where('resolved', '==', false)
    );
    const snap = await getDocs(q);
    
    if (snap.docs.length === 0) {
      return { autoSettled: false, leftover: 0, docId: null };
    }

    const rbDoc = snap.docs[0];
    const rbData = rbDoc.data();
    const rbAmount = rbData.amount || 0;

    if (rbAmount >= debtAmount - 0.01) {
      // Remaining balance is enough to cover debt
      const leftover = rbAmount - debtAmount;
      
      // Update remaining balance
      await resolveRemainingBalance(rbDoc.id, leftover);
      
      return { autoSettled: true, leftover: parseFloat(leftover.toFixed(2)), docId: rbDoc.id };
    }

    return { autoSettled: false, leftover: 0, docId: null };
  } catch (err) {
    console.error('Error checking auto-settle:', err);
    return { autoSettled: false, leftover: 0, docId: null };
  }
};

/**
 * Net a new expense share with existing remaining balance
 * Used when recording new expense and payer already has remaining balance
 * @param {string} payerUid - User who paid
 * @param {string} participantUid - Participant who owes share
 * @param {number} shareAmount - Participant's share in new expense
 * @returns {Promise<{netShare: number, autoSettled: boolean, message: string}>}
 */
export const netExpenseWithRemainingBalance = async (payerUid, participantUid, shareAmount) => {
  try {
    // Check if participantUid has remaining balance owed FROM payerUid (i.e. participant overpaid payer)
    const q = query(
      collection(db, 'remainingBalances'),
      where('fromUid', '==', participantUid),
      where('toUid', '==', payerUid),
      where('resolved', '==', false)
    );
    const snap = await getDocs(q);

    if (snap.docs.length === 0) {
      return { netShare: shareAmount, autoSettled: false, message: '', consumedAmount: 0 };
    }

    const rbDoc = snap.docs[0];
    const rbData = rbDoc.data();
    const rbAmount = rbData.amount || 0;
    
    // Net the amounts: participantUid's share - payerUid's remaining balance
    const netShare = shareAmount - rbAmount;

    if (netShare <= 0.01) {
      // New expense fully covered by remaining balance
      const leftover = Math.abs(netShare);
      
      // Update remaining balance - now payerUid owes participantUid the leftover
      if (leftover > 0.01) {
        // Flip the direction - create new remaining balance opposite direction
        await resolveRemainingBalance(rbDoc.id, 0);
        await createRemainingBalance(participantUid, payerUid, leftover, rbData.groupId);
      } else {
        // Fully settled
        await resolveRemainingBalance(rbDoc.id, 0);
      }
      
      return { netShare: 0, autoSettled: true, message: 'Expense auto-settled', consumedAmount: shareAmount };
    } else {
      // Partially covered
      // Resolve the remaining balance as fully consumed
      await resolveRemainingBalance(rbDoc.id, 0);
      
      return { netShare: parseFloat(netShare.toFixed(2)), autoSettled: true, message: 'Partially auto-settled', consumedAmount: rbAmount };
    }
  } catch (err) {
    console.error('Error netting expense with remaining balance:', err);
    return { netShare: shareAmount, autoSettled: false, message: '', consumedAmount: 0 };
  }
};
