// src/services/expenseService.js
import {
  collection, doc, addDoc, getDoc, getDocs, updateDoc,
  query, where, orderBy, serverTimestamp, writeBatch, increment,
} from 'firebase/firestore';
import { db } from './firebase';
import { recalculateBalances } from '../utils/balanceCalculator';
import { netExpenseWithRemainingBalance } from './remainingBalanceService';

// ─── Split Types ──────────────────────────────────────────────────────────────
export const SPLIT_TYPES = {
  EQUAL: 'equal',
  EXACT: 'exact',
  PERCENTAGE: 'percentage',
};

// ─── Calculate Splits ─────────────────────────────────────────────────────────
export const calculateSplits = (amount, splitType, participants) => {
  const splits = {};
  if (splitType === SPLIT_TYPES.EQUAL) {
    const share = parseFloat((amount / participants.length).toFixed(2));
    let remaining = amount;
    participants.forEach((p, i) => {
      if (i === participants.length - 1) {
        splits[p.uid] = parseFloat(remaining.toFixed(2));
      } else {
        splits[p.uid] = share;
        remaining -= share;
      }
    });
  } else if (splitType === SPLIT_TYPES.EXACT) {
    participants.forEach(p => { splits[p.uid] = parseFloat(p.amount || 0); });
  } else if (splitType === SPLIT_TYPES.PERCENTAGE) {
    participants.forEach(p => {
      splits[p.uid] = parseFloat(((amount * (p.percentage || 0)) / 100).toFixed(2));
    });
  }
  return splits;
};

// ─── Add Expense ──────────────────────────────────────────────────────────────
export const addExpense = async ({
  description, amount, paidBy, splitType, participants,
  groupId = null, category, date, notes,
}) => {
  const splits = calculateSplits(amount, splitType, participants);
  const batch = writeBatch(db);
  const autoSettledParticipants = {}; // Track which participants auto-settled

  // Create expense document
  const expenseRef = doc(collection(db, 'expenses'));
  batch.set(expenseRef, {
    description,
    amount: parseFloat(amount),
    paidBy, // uid of payer
    splitType,
    splits, // { uid: amount }
    participantIds: participants.map(p => p.uid),
    groupId,
    category: category || 'food',
    date: date || new Date().toISOString(),
    notes: notes || '',
    isDeleted: false,
    isSettled: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Create balance ledger entries for each participant (with remaining balance netting)
  // Use async loop to handle remaining balance checks
  const participantProcessing = participants.map(async (p) => {
    if (p.uid === paidBy) return null; // payer doesn't owe themselves
    const owedAmount = splits[p.uid] || 0;
    if (owedAmount === 0) return null;

    // Check if paidBy has remaining balance owed to p.uid
    const netResult = await netExpenseWithRemainingBalance(paidBy, p.uid, owedAmount);
    autoSettledParticipants[p.uid] = netResult.autoSettled;

    return {
      participantUid: p.uid,
      netAmount: netResult.netShare,
      autoSettled: netResult.autoSettled,
    };
  });

  const processedParticipants = await Promise.all(participantProcessing);

  // Add balance entries for non-zero amounts
  processedParticipants.forEach(result => {
    if (!result) return;
    if (result.netAmount <= 0.01) return; // Skip if fully netted

    const ledgerRef = doc(collection(db, 'balances'));
    // participant owes paidBy the netAmount
    batch.set(ledgerRef, {
      debtorId: result.participantUid,       // who owes
      creditorId: paidBy,                    // who is owed
      amount: result.netAmount,
      expenseId: expenseRef.id,
      groupId,
      isSettled: result.autoSettled ? true : false,
      autoSettled: result.autoSettled || false,
      createdAt: serverTimestamp(),
    });
  });

  // Update group total if group expense
  if (groupId) {
    batch.update(doc(db, 'groups', groupId), {
      totalExpenses: increment(parseFloat(amount)),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return expenseRef.id;
};

// ─── Get Expense ──────────────────────────────────────────────────────────────
export const getExpense = async (expenseId) => {
  const snap = await getDoc(doc(db, 'expenses', expenseId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

// ─── Get User Expenses (non-group / all) ──────────────────────────────────────
export const getUserExpenses = async (uid) => {
  const q = query(
    collection(db, 'expenses'),
    where('participantIds', 'array-contains', uid),
    where('isDeleted', '==', false),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

// ─── Delete Expense ───────────────────────────────────────────────────────────
export const deleteExpense = async (expenseId, groupId, amount) => {
  const batch = writeBatch(db);
  batch.update(doc(db, 'expenses', expenseId), {
    isDeleted: true,
    updatedAt: serverTimestamp(),
  });
  if (groupId) {
    batch.update(doc(db, 'groups', groupId), {
      totalExpenses: increment(-parseFloat(amount)),
      updatedAt: serverTimestamp(),
    });
  }
  // Mark related balance entries as deleted
  const q = query(collection(db, 'balances'), where('expenseId', '==', expenseId));
  const snap = await getDocs(q);
  snap.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();
};

// ─── Get User Balances ────────────────────────────────────────────────────────
export const getUserBalances = async (uid) => {
  // What others owe me
  const creditorQ = query(
    collection(db, 'balances'),
    where('creditorId', '==', uid),
    where('isSettled', '==', false)
  );
  // What I owe others
  const debtorQ = query(
    collection(db, 'balances'),
    where('debtorId', '==', uid),
    where('isSettled', '==', false)
  );
  const [creditorSnap, debtorSnap] = await Promise.all([
    getDocs(creditorQ),
    getDocs(debtorQ),
  ]);

  const creditorEntries = creditorSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const debtorEntries = debtorSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  return recalculateBalances(uid, creditorEntries, debtorEntries);
};
