// src/services/settlementService.js
import {
  collection, doc, addDoc, getDoc, getDocs, updateDoc,
  query, where, serverTimestamp, writeBatch, orderBy, Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { createRemainingBalance, checkAndAutoSettle } from './remainingBalanceService';
import {
  notifySettleRequest,
  notifySettleReminder,
  notifySettleConfirmed,
} from './notificationService';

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
export const recordSettlement = async ({ payerId, receiverId, amount, exactOwed, groupId, note, type = 'manual', expenseId = null }) => {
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
    expenseId: expenseId || null,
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

// ─── Get Group Settlements Received By User ────────────────────────────────────
/**
 * Fetch settlements where user is the receiver AND the settlement belongs to a group.
 * Replaces the direct `where('groupId', '!=', null)` inequality query in Dashboard.jsx.
 * The groupId filter is applied client-side to avoid needing a composite inequality index.
 * @param {string} uid - UID of the receiving user
 * @returns {Promise<Object[]>}
 */
export const getGroupSettlementsReceivedByUser = async (uid) => {
  const snap = await getDocs(
    query(
      collection(db, 'settlements'),
      where('receiverId', '==', uid),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(s => s.groupId != null);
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

// ─── Settlement Requests (Pending State) ─────────────────────────────────────

/**
 * Create a settlement request from creditor → debtor
 * (creditor = person who is owed money; debtor = person who owes)
 * @param {Object} p
 * @param {string} p.creditorId - user who is owed (requests payment)
 * @param {string} p.debtorId   - user who owes
 * @param {number} p.amount     - exact amount being requested
 * @param {string} [p.note]     - optional note
 * @param {string} [p.groupId]  - optional group context
 * @returns {Promise<string>} - document ID
 */
export const createSettlementRequest = async ({ creditorId, debtorId, amount, note = '', groupId = null }) => {
  // Prevent duplicate pending requests between the same pair
  const existing = await getPendingSettlementRequestBetween(creditorId, debtorId);
  if (existing) {
    throw new Error('A pending settlement request already exists between you and this person.');
  }

  const ref = await addDoc(collection(db, 'settlementRequests'), {
    creditorId,
    debtorId,
    amount: parseFloat(amount),
    note,
    groupId,
    status: 'pending',        // pending | approved | rejected
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
};

/**
 * Get all pending settlement requests where user is the debtor (incoming)
 * @param {string} uid
 */
export const getIncomingSettlementRequests = async (uid) => {
  const q = query(
    collection(db, 'settlementRequests'),
    where('debtorId', '==', uid),
    where('status', '==', 'pending'),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

/**
 * Get all settlement requests where user is the creditor (outgoing)
 * @param {string} uid
 */
export const getOutgoingSettlementRequests = async (uid) => {
  const q = query(
    collection(db, 'settlementRequests'),
    where('creditorId', '==', uid),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

/**
 * Check if there is already a pending settlement request between two users
 * (in either direction)
 * @param {string} uid1
 * @param {string} uid2
 * @returns {Promise<Object|null>}
 */
export const getPendingSettlementRequestBetween = async (uid1, uid2) => {
  const [q1snap, q2snap] = await Promise.all([
    getDocs(query(
      collection(db, 'settlementRequests'),
      where('creditorId', '==', uid1),
      where('debtorId', '==', uid2),
      where('status', '==', 'pending')
    )),
    getDocs(query(
      collection(db, 'settlementRequests'),
      where('creditorId', '==', uid2),
      where('debtorId', '==', uid1),
      where('status', '==', 'pending')
    )),
  ]);
  if (!q1snap.empty) return { id: q1snap.docs[0].id, ...q1snap.docs[0].data() };
  if (!q2snap.empty) return { id: q2snap.docs[0].id, ...q2snap.docs[0].data() };
  return null;
};

/**
 * Respond to an incoming settlement request
 * @param {Object} p
 * @param {string} p.requestId      - ID of the settlementRequest doc
 * @param {'approved'|'rejected'} p.action
 * @param {string} p.responderId    - UID of user responding (should be debtor)
 * @returns {Promise<{settlementId?: string}>}
 */
export const respondToSettlementRequest = async ({ requestId, action, responderId }) => {
  const reqRef = doc(db, 'settlementRequests', requestId);
  const reqSnap = await getDoc(reqRef);
  if (!reqSnap.exists()) throw new Error('Settlement request not found.');

  const data = reqSnap.data();
  if (data.status !== 'pending') throw new Error('This request has already been responded to.');
  if (data.debtorId !== responderId) throw new Error('You are not the debtor of this request.');

  if (action === 'rejected') {
    await updateDoc(reqRef, { status: 'rejected', updatedAt: serverTimestamp() });
    return { rejected: true };
  }

  // action === 'approved' → record the settlement
  const result = await recordSettlement({
    payerId: data.debtorId,
    receiverId: data.creditorId,
    amount: data.amount,
    exactOwed: data.amount,
    groupId: data.groupId || null,
    note: data.note || `Approved settlement request`,
    type: 'request',
  });

  await updateDoc(reqRef, {
    status: 'approved',
    settlementId: result.settId,
    updatedAt: serverTimestamp(),
  });

  return { settlementId: result.settId, approved: true };
};

// ─── Direct Balance Request / Remind / Mark as Paid ─────────────────────────

/**
 * Debtor requests settlement on a balance document.
 * Sets settleRequestStatus='pending', settleRequestedAt=serverTimestamp(), settleRequestedBy=debtorUid
 * and creates a notification of type 'settle_request' for the creditor.
 */
export const requestBalanceSettlement = async ({ balanceId, debtorUid, creditorUid, amount, debtorName, creditorName, currency = 'LKR' }) => {
  const balRef = doc(db, 'balances', balanceId);
  const balSnap = await getDoc(balRef);
  const balData = balSnap.exists() ? balSnap.data() : null;
  const expenseId = balData?.expenseId || null;
  const groupId = balData?.groupId || null;

  await updateDoc(balRef, {
    settleRequestStatus: 'pending',
    settleRequestedAt: serverTimestamp(),
    settleRequestedBy: debtorUid,
  });

  await notifySettleRequest({
    debtorUid,
    creditorUid,
    amount,
    debtorName,
    creditorName,
    balanceId,
    expenseId,
    groupId,
    currency,
  });
};

/**
 * Creditor sends a reminder to debtor on a balance document.
 * Updates lastRemindedAt on the balance doc and writes a notification (type: 'settle_reminder').
 */
export const sendBalanceReminder = async ({ balanceId, creditorUid, debtorUid, amount, creditorName, debtorName, currency = 'LKR', isAutomatic = false }) => {
  const balRef = doc(db, 'balances', balanceId);
  const balSnap = await getDoc(balRef);
  const balData = balSnap.exists() ? balSnap.data() : null;
  const expenseId = balData?.expenseId || null;
  const groupId = balData?.groupId || null;
  const originalRequestedAt = balData?.settleRequestedAt || balData?.createdAt || null;

  await updateDoc(balRef, {
    lastRemindedAt: serverTimestamp(),
  });

  await notifySettleReminder({
    creditorUid,
    debtorUid,
    amount,
    creditorName,
    debtorName,
    balanceId,
    expenseId,
    groupId,
    currency,
    originalRequestedAt,
    isAutomatic,
  });
};

/**
 * Creditor marks a pending balance as paid (Mark as Paid).
 * Sets isSettled=true, settleRequestStatus='settled', settledAt=serverTimestamp(),
 * records the settlement via recordSettlement(), and sends notification (type: 'settle_confirmed').
 */
export const markBalanceAsPaid = async ({ balanceId, debtorId, creditorId, amount, creditorName, debtorName, groupId = null, currency = 'LKR' }) => {
  const balRef = doc(db, 'balances', balanceId);
  const balSnap = await getDoc(balRef);
  const balData = balSnap.exists() ? balSnap.data() : null;
  const expenseId = balData?.expenseId || null;
  const exactAmount = parseFloat(amount || balData?.amount || 0);

  // Record settlement in settlements collection
  const result = await recordSettlement({
    payerId: debtorId,
    receiverId: creditorId,
    amount: exactAmount,
    exactOwed: exactAmount,
    groupId: groupId || balData?.groupId || null,
    note: 'Marked as paid',
    type: 'request',
    expenseId,
  });

  // Ensure this specific balance doc has settleRequestStatus='settled'
  await updateDoc(balRef, {
    isSettled: true,
    settleRequestStatus: 'settled',
    settledAt: serverTimestamp(),
    settlementId: result.settId,
  });

  // Notify debtor
  await notifySettleConfirmed({
    creditorUid: creditorId,
    debtorUid: debtorId,
    amount: exactAmount,
    creditorName,
    debtorName,
    balanceId,
    expenseId,
    groupId: groupId || balData?.groupId || null,
    currency,
  });

  return result;
};

