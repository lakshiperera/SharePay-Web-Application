// src/services/settlementService.js
import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, serverTimestamp, writeBatch, orderBy, Timestamp,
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
 * @returns {Promise<{settId: string, isPartial: boolean, remaining: number, autoSettled: boolean}>}
 */
export const recordSettlement = async ({ payerId, receiverId, amount, exactOwed, groupId, note, type = 'manual' }) => {
  let autoSettleResult = { autoSettled: false, leftover: 0, docId: null };
  
  const amountPaid = parseFloat(amount);
  const exactOwedAmount = parseFloat(exactOwed ?? amountPaid);

  // First, check if payerId has remaining balance that can auto-settle
  try {
    autoSettleResult = await checkAndAutoSettle(payerId, receiverId, exactOwedAmount);
  } catch (err) {
    console.error('Error checking auto-settle:', err);
  }
  const isPartial = amountPaid < (exactOwedAmount - 0.01);
  const remaining = isPartial ? parseFloat((exactOwedAmount - amountPaid).toFixed(2)) : 0;

  const batch = writeBatch(db);

  // Create settlement record
  const settlementRef = doc(collection(db, 'settlements'));
  batch.set(settlementRef, {
    payerId,
    receiverId,
    amount: amountPaid,
    exactOwed: exactOwedAmount,
    isPartial,
    remaining,
    status: isPartial ? 'partial' : 'settled',
    autoSettled: autoSettleResult.autoSettled,
    leftover: autoSettleResult.leftover,
    groupId: groupId || null,
    note: note || '',
    createdAt: Timestamp.now(),
  });

  // Update matching balance entries
  const balQ = query(
    collection(db, 'balances'),
    where('debtorId', '==', payerId),
    where('creditorId', '==', receiverId),
    where('isSettled', '==', false),
    ...(groupId ? [where('groupId', '==', groupId)] : [])
  );
  const snap = await getDocs(balQ);

  let remainingToSettle = amountPaid;

  snap.docs.forEach(d => {
    const bal = d.data();
    if (remainingToSettle <= 0) return;

    if (remainingToSettle >= bal.amount - 0.01) {
      // Fully settle this entry
      batch.update(d.ref, {
        isSettled: true,
        settledAt: Timestamp.now(),
        settlementId: settlementRef.id,
      });
      remainingToSettle -= bal.amount;
    } else {
      // Partially reduce this entry — DO NOT mark as settled
      batch.update(d.ref, {
        amount: parseFloat((bal.amount - remainingToSettle).toFixed(2)),
        partiallyPaid: true,
        lastPartialAt: Timestamp.now(),
        lastPartialSettlementId: settlementRef.id,
      });
      remainingToSettle = 0;
    }
  });

  // Check for overpayment after settlement
  if (amountPaid > exactOwedAmount + 0.01) {
    const overpayment = amountPaid - exactOwedAmount;
    batch.commit().then(async () => {
      try {
        await createRemainingBalance(payerId, receiverId, overpayment, groupId || null);
      } catch (err) {
        console.error('Error creating remaining balance for overpayment:', err);
      }
    });
    return {
      settId: settlementRef.id,
      isPartial: false,
      remaining: 0,
      autoSettled: autoSettleResult.autoSettled,
    };
  }

  await batch.commit();
  return {
    settId: settlementRef.id,
    isPartial,
    remaining,
    autoSettled: autoSettleResult.autoSettled,
  };
};

export const recordAutoSettlement = async ({ payerId, receiverId, amount, groupId = null, note = '' }) => {
  const amountPaid = parseFloat(amount);
  try {
    const autoSettleResult = await checkAndAutoSettle(payerId, receiverId, amountPaid);
    if (!autoSettleResult.autoSettled) {
      return { autoSettled: false };
    }

    const batch = writeBatch(db);
    const settlementRef = doc(collection(db, 'settlements'));
    batch.set(settlementRef, {
      payerId,
      receiverId,
      amount: amountPaid,
      exactOwed: amountPaid,
      isPartial: false,
      remaining: 0,
      status: 'settled',
      autoSettled: true,
      leftover: autoSettleResult.leftover,
      type: 'auto',
      groupId: groupId || null,
      note: note || 'Auto-settled from remaining balance',
      createdAt: Timestamp.now(),
    });

    const balQ = query(
      collection(db, 'balances'),
      where('debtorId', '==', payerId),
      where('creditorId', '==', receiverId),
      where('isSettled', '==', false),
      ...(groupId ? [where('groupId', '==', groupId)] : [])
    );
    const snap = await getDocs(balQ);

    let remainingToSettle = amountPaid;
    snap.docs.forEach(d => {
      const bal = d.data();
      if (remainingToSettle <= 0) return;

      if (remainingToSettle >= bal.amount - 0.01) {
        batch.update(d.ref, {
          isSettled: true,
          settledAt: Timestamp.now(),
          settlementId: settlementRef.id,
        });
        remainingToSettle -= bal.amount;
      } else {
        batch.update(d.ref, {
          amount: parseFloat((bal.amount - remainingToSettle).toFixed(2)),
          partiallyPaid: true,
          lastPartialAt: Timestamp.now(),
          lastPartialSettlementId: settlementRef.id,
        });
        remainingToSettle = 0;
      }
    });

    await batch.commit();
    return { autoSettled: true, settlementId: settlementRef.id, leftover: autoSettleResult.leftover };
  } catch (err) {
    console.error('Error recording auto settlement:', err);
    return { autoSettled: false };
  }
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

// ─── Get Partial Payment Info ─────────────────────────────────────────────────
/**
 * Get partial payment info between two users (most recent partial settlement if any)
 * @param {string} payerId - User who paid
 * @param {string} receiverId - User who received
 * @returns {Promise<{isPartial: boolean, remaining: number, settlementId: string} | null>}
 */
export const getPartialPaymentInfo = async (payerId, receiverId) => {
  const q = query(
    collection(db, 'settlements'),
    where('payerId', '==', payerId),
    where('receiverId', '==', receiverId),
    where('status', '==', 'partial'),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  
  const settlement = snap.docs[0].data();
  return {
    isPartial: settlement.isPartial || false,
    remaining: settlement.remaining || 0,
    settlementId: snap.docs[0].id,
  };
};
