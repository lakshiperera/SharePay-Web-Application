// src/services/settlementService.js
import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, serverTimestamp, writeBatch, orderBy,
} from 'firebase/firestore';
import { db } from './firebase';
import { createRemainingBalance, checkAndAutoSettle } from './remainingBalanceService';

// ─── Record Settlement ────────────────────────────────────────────────────────
/**
 * Record a settlement between two users
 * @param {Object} params - Settlement parameters
 * @param {string} params.payerId - User paying
 * @param {string} params.receiverId - User receiving
 * @param {number} params.amount - Amount being paid (can be more than exactOwed)
 * @param {number} params.exactOwed - Exact amount owed before settlement
 * @param {string} params.groupId - Optional group ID
 * @param {string} params.note - Optional note
 * @returns {Promise<{settId: string, autoSettled: boolean, leftover: number}>}
 */
export const recordSettlement = async ({ payerId, receiverId, amount, exactOwed, groupId, note }) => {
  let autoSettleResult = { autoSettled: false, leftover: 0, docId: null };
  
  // First, check if payerId has remaining balance that can auto-settle
  try {
    autoSettleResult = await checkAndAutoSettle(payerId, receiverId, parseFloat(exactOwed));
  } catch (err) {
    console.error('Error checking auto-settle:', err);
  }

  const batch = writeBatch(db);

  // Create settlement record
  const settlementRef = doc(collection(db, 'settlements'));
  batch.set(settlementRef, {
    payerId,
    receiverId,
    amount: parseFloat(amount),
    exactOwed: parseFloat(exactOwed),
    autoSettled: autoSettleResult.autoSettled,
    leftover: autoSettleResult.leftover,
    groupId: groupId || null,
    note: note || '',
    createdAt: serverTimestamp(),
  });

  // If NOT auto-settled, mark matching balance entries as settled
  if (!autoSettleResult.autoSettled) {
    const balQ = query(
      collection(db, 'balances'),
      where('debtorId', '==', payerId),
      where('creditorId', '==', receiverId),
      where('isSettled', '==', false),
      ...(groupId ? [where('groupId', '==', groupId)] : [])
    );
    const snap = await getDocs(balQ);

    let remaining = parseFloat(exactOwed);
    snap.docs.forEach(d => {
      const bal = d.data();
      if (remaining <= 0) return;
      if (bal.amount <= remaining) {
        batch.update(d.ref, { isSettled: true, settledAt: serverTimestamp(), settlementId: settlementRef.id });
        remaining -= bal.amount;
      } else {
        // Partial settlement — update amount
        batch.update(d.ref, { amount: parseFloat((bal.amount - remaining).toFixed(2)) });
        remaining = 0;
      }
    });

    // Check for overpayment after settlement
    const amountPaid = parseFloat(amount);
    const exactOwedAmount = parseFloat(exactOwed);
    if (amountPaid > exactOwedAmount + 0.01) {
      const overpayment = amountPaid - exactOwedAmount;
      // Add to batch but commit after batch.commit()
      batch.commit().then(async () => {
        try {
          await createRemainingBalance(payerId, receiverId, overpayment, groupId || null);
        } catch (err) {
          console.error('Error creating remaining balance for overpayment:', err);
        }
      });
      await batch.commit();
      return { settId: settlementRef.id, autoSettled: false, leftover: 0 };
    }
  }

  await batch.commit();
  return { settId: settlementRef.id, autoSettled: autoSettleResult.autoSettled, leftover: autoSettleResult.leftover };
};

// ─── Get User Settlements ─────────────────────────────────────────────────────
export const getUserSettlements = async (uid) => {
  const [payerSnap, receiverSnap] = await Promise.all([
    getDocs(query(collection(db, 'settlements'), where('payerId', '==', uid), orderBy('createdAt', 'desc'))),
    getDocs(query(collection(db, 'settlements'), where('receiverId', '==', uid), orderBy('createdAt', 'desc'))),
  ]);
  const all = [
    ...payerSnap.docs.map(d => ({ id: d.id, ...d.data(), direction: 'paid' })),
    ...receiverSnap.docs.map(d => ({ id: d.id, ...d.data(), direction: 'received' })),
  ];
  return all.sort((a, b) => b.createdAt?.seconds - a.createdAt?.seconds);
};
