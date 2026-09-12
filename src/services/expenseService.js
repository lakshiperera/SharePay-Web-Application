// src/services/expenseService.js
import {
  collection, doc, addDoc, getDoc, getDocs, updateDoc,
  query, where, orderBy, serverTimestamp, writeBatch, increment, Timestamp,
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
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
  groupId = null, category, date, notes, createdBy,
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
    createdBy: createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Create balance ledger entries for each participant (with remaining balance and auto-netting)
  const participantProcessing = participants.map(async (p) => {
    if (p.uid === paidBy) return null;
    const owedAmount = splits[p.uid] || 0;
    if (owedAmount === 0) return null;

    // 1. Check for plus balance
    const netResult = await netExpenseWithRemainingBalance(paidBy, p.uid, owedAmount);
    
    let finalNetAmount = netResult.netShare;
    let netAmountConsumed = 0;
    let autoSettledNetting = false;
    let oldBalancesToUpdate = [];

    // 2. Check for existing balance (paidBy owes p.uid)
    if (finalNetAmount > 0) {
      const oldBalQ = query(
        collection(db, 'balances'),
        where('debtorId', '==', paidBy),
        where('creditorId', '==', p.uid),
        where('isSettled', '==', false)
      );
      const oldBalSnap = await getDocs(oldBalQ);
      
      let remainingToNet = finalNetAmount;
      for (const d of oldBalSnap.docs) {
        if (remainingToNet <= 0.01) break;
        const bal = d.data();
        if (remainingToNet >= bal.amount - 0.01) {
          oldBalancesToUpdate.push({ ref: d.ref, type: 'full', amount: bal.amount });
          netAmountConsumed += bal.amount;
          remainingToNet -= bal.amount;
        } else {
          oldBalancesToUpdate.push({ ref: d.ref, type: 'partial', amount: bal.amount - remainingToNet });
          netAmountConsumed += remainingToNet;
          remainingToNet = 0;
        }
      }
      if (netAmountConsumed > 0.01) {
        autoSettledNetting = true;
        finalNetAmount = remainingToNet;
      }
    }

    return {
      participantUid: p.uid,
      originalAmount: owedAmount,
      plusBalanceConsumed: netResult.consumedAmount,
      autoSettledPlus: netResult.autoSettled,
      netAmountConsumed,
      autoSettledNetting,
      finalAmount: finalNetAmount,
      oldBalancesToUpdate
    };
  });

  const processedParticipants = await Promise.all(participantProcessing);

  processedParticipants.forEach(result => {
    if (!result) return;

    // Apply old balance updates to batch
    result.oldBalancesToUpdate.forEach(update => {
      if (update.type === 'full') {
        batch.update(update.ref, {
          isSettled: true,
          settledAt: Timestamp.now(),
          autoNetSettled: true
        });
      } else {
        batch.update(update.ref, {
          amount: parseFloat(update.amount.toFixed(2)),
          partiallyPaid: true,
          lastPartialAt: Timestamp.now()
        });
      }
    });

    // 1. Plus balance settlement record
    if (result.autoSettledPlus && result.plusBalanceConsumed > 0.01) {
      const settlementRef = doc(collection(db, 'settlements'));
      batch.set(settlementRef, {
        type: 'auto_plus_balance',
        payerId: result.participantUid,
        receiverId: paidBy,
        amount: result.plusBalanceConsumed,
        initialAmount: result.originalAmount,
        netAmount: result.originalAmount - result.plusBalanceConsumed,
        expenseId: expenseRef.id,
        groupId: groupId || null,
        autoSettled: true,
        createdAt: serverTimestamp(),
      });
    }

    // 2. Netting settlement record
    if (result.autoSettledNetting && result.netAmountConsumed > 0.01) {
      const settlementRef = doc(collection(db, 'settlements'));
      batch.set(settlementRef, {
        type: 'auto_netting',
        payerId: result.participantUid,
        receiverId: paidBy,
        amount: result.netAmountConsumed,
        initialAmount: result.originalAmount - (result.plusBalanceConsumed || 0),
        netAmount: result.finalAmount,
        expenseId: expenseRef.id,
        groupId: groupId || null,
        autoSettled: true,
        createdAt: serverTimestamp(),
      });
    }

    // 3. New balance entry
    if (result.finalAmount > 0.01) {
      const ledgerRef = doc(collection(db, 'balances'));
      batch.set(ledgerRef, {
        debtorId: result.participantUid,
        creditorId: paidBy,
        amount: parseFloat(result.finalAmount.toFixed(2)),
        expenseId: expenseRef.id,
        groupId,
        isSettled: false,
        autoSettled: false,
        createdAt: serverTimestamp(),
      });
    }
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

// ─── Edit Expense ─────────────────────────────────────────────────────────────
export const editExpense = async (expenseIdOrPayload, updatedDataArg, editorUidArg, editorNameArg) => {
  let expenseId;
  let updatedData;
  let editorUid;
  let editorName;

  if (typeof expenseIdOrPayload === 'object' && expenseIdOrPayload !== null) {
    expenseId = expenseIdOrPayload.expenseId || expenseIdOrPayload.id;
    updatedData = expenseIdOrPayload;
    editorUid = expenseIdOrPayload.currentUserUid || expenseIdOrPayload.editorUid || expenseIdOrPayload.createdBy;
    editorName = expenseIdOrPayload.editorName || expenseIdOrPayload.userName || 'User';
  } else {
    expenseId = expenseIdOrPayload;
    updatedData = updatedDataArg || {};
    editorUid = editorUidArg;
    editorName = editorNameArg || 'User';
  }

  const batch = writeBatch(db);
  const expenseRef = doc(db, 'expenses', expenseId);
  const expenseSnap = await getDoc(expenseRef);
  
  if (!expenseSnap.exists()) throw new Error('Expense not found');
  
  const expense = expenseSnap.data();
  const oldAmount = parseFloat(expense.amount) || 0;
  const newAmount = updatedData.amount !== undefined ? parseFloat(updatedData.amount) : oldAmount;
  const amountChanged = Math.abs(newAmount - oldAmount) > 0.001;

  // Track edited fields for history
  const changedFields = [];
  if (updatedData.description && updatedData.description.trim() !== expense.description) {
    changedFields.push('Description');
  }
  if (amountChanged) {
    changedFields.push(`Amount (${oldAmount.toFixed(2)} → ${newAmount.toFixed(2)})`);
  }
  if (updatedData.category && updatedData.category !== expense.category) {
    changedFields.push('Category');
  }
  if (updatedData.splitType && updatedData.splitType !== expense.splitType) {
    changedFields.push('Split method');
  }
  if (updatedData.paidBy && updatedData.paidBy !== expense.paidBy) {
    changedFields.push('Paid by');
  }
  if (updatedData.date && updatedData.date !== expense.date) {
    changedFields.push('Date');
  }
  if (updatedData.notes !== undefined && updatedData.notes !== expense.notes) {
    changedFields.push('Notes');
  }

  // Extract UIDs from participants if they're objects
  const newParticipantUids = updatedData.participants ? 
    updatedData.participants.map(p => typeof p === 'string' ? p : p.uid).sort() :
    null;
  const oldParticipantUids = (expense.participantIds || []).slice().sort();
  const participantsChanged = newParticipantUids && 
    JSON.stringify(newParticipantUids) !== JSON.stringify(oldParticipantUids);

  if (participantsChanged) {
    changedFields.push('Participants');
  }

  // Recalculate splits if needed
  let newSplits = expense.splits;
  if (amountChanged || participantsChanged || updatedData.splitType || updatedData.participants) {
    const participants = updatedData.participants || (expense.participantIds || []).map(uid => ({ uid }));
    const splitType = updatedData.splitType || expense.splitType || SPLIT_TYPES.EQUAL;
    newSplits = calculateSplits(newAmount, splitType, 
      participants.map(p => typeof p === 'string' ? { uid: p } : p)
    );
  }

  // Build edit history entry
  const editEntry = {
    editedBy: editorName,
    editedByUid: editorUid || null,
    editedAt: Timestamp.now(),
    fields: changedFields.length > 0 ? changedFields : ['Details updated'],
  };

  const newPaidBy = updatedData.paidBy || expense.paidBy;

  // Update expense document
  batch.update(expenseRef, {
    ...(updatedData.description && { description: updatedData.description.trim() }),
    ...(amountChanged && { amount: newAmount }),
    ...(updatedData.category && { category: updatedData.category }),
    ...(updatedData.splitType && { splitType: updatedData.splitType }),
    ...(updatedData.paidBy && { paidBy: newPaidBy }),
    ...(updatedData.date && { date: updatedData.date }),
    ...(updatedData.notes !== undefined && { notes: updatedData.notes }),
    ...(participantsChanged && { participantIds: newParticipantUids }),
    splits: newSplits,
    editHistory: [...(expense.editHistory || []), editEntry],
    updatedAt: serverTimestamp(),
  });

  // If participants, splits, amounts or payer changed, recalculate balances
  if (amountChanged || participantsChanged || updatedData.splitType || updatedData.paidBy) {
    // Delete old balance entries for this expense
    const oldBalQ = query(collection(db, 'balances'), where('expenseId', '==', expenseId));
    const oldBalSnap = await getDocs(oldBalQ);
    oldBalSnap.docs.forEach(d => batch.delete(d.ref));
    
    // Create new balance entries
    const finalParticipants = updatedData.participants ? 
      updatedData.participants.map(p => typeof p === 'string' ? { uid: p } : p) :
      (expense.participantIds || []).map(uid => ({ uid }));
    
    finalParticipants.forEach(p => {
      if (p.uid === newPaidBy) return;
      const owed = newSplits[p.uid] || 0;
      if (owed > 0.01) {
        const ledgerRef = doc(collection(db, 'balances'));
        batch.set(ledgerRef, {
          debtorId: p.uid,
          creditorId: newPaidBy,
          amount: parseFloat(owed.toFixed(2)),
          expenseId: expenseId,
          groupId: expense.groupId || null,
          isSettled: false,
          autoSettled: false,
          createdAt: serverTimestamp(),
        });
      }
    });
    
    // Update group total if changed
    if (expense.groupId && amountChanged) {
      const amountDiff = newAmount - oldAmount;
      batch.update(doc(db, 'groups', expense.groupId), {
        totalExpenses: increment(amountDiff),
        updatedAt: serverTimestamp(),
      });
    }
  }
  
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

  const balances = recalculateBalances(uid, creditorEntries, debtorEntries);

  // Build per-friend expenseId lists from raw balance ledger entries
  const expenseIdsByFriend = {};
  [...creditorEntries, ...debtorEntries].forEach(entry => {
    const otherUid = entry.creditorId === uid ? entry.debtorId : entry.creditorId;
    if (!expenseIdsByFriend[otherUid]) expenseIdsByFriend[otherUid] = [];
    if (entry.expenseId && !expenseIdsByFriend[otherUid].includes(entry.expenseId)) {
      expenseIdsByFriend[otherUid].push(entry.expenseId);
    }
  });

  // Fetch expense descriptions and dates for all expenseIds
  const allExpenseIds = [...new Set(Object.values(expenseIdsByFriend).flat())];
  const expenseDescMap = {}; // { expenseId: description }
  const expenseDateMap = {}; // { expenseId: date }
  if (allExpenseIds.length > 0) {
    await Promise.all(allExpenseIds.map(async (eid) => {
      const snap = await getDoc(doc(db, 'expenses', eid));
      if (snap.exists()) {
        const data = snap.data();
        expenseDescMap[eid] = data.description || '';
        expenseDateMap[eid] = data.date ? new Date(data.date) : null;
      }
    }));
  }

  const balancesWithDescriptions = {};
  for (const [otherUid, amount] of Object.entries(balances)) {
    const eids = expenseIdsByFriend[otherUid] || [];
    // Build array of { expenseId, description } for linked expense chips
    const expenseLinks = eids.map(eid => ({
      expenseId: eid,
      description: expenseDescMap[eid] || '',
    })).filter(e => e.description);

    // Oldest expense date
    let oldestDate = null;
    eids.forEach(eid => {
      const date = expenseDateMap[eid];
      if (date) {
        if (!oldestDate || date < oldestDate) {
          oldestDate = date;
        }
      }
    });

    // Find relevant balance entries between uid and otherUid
    const friendEntries = [...creditorEntries, ...debtorEntries].filter(
      entry => (entry.creditorId === uid && entry.debtorId === otherUid) ||
               (entry.debtorId === uid && entry.creditorId === otherUid)
    );

    // Get latest active balance entry
    const primaryBalanceEntry = friendEntries[0] || null;

    // Check if any active entry has a pending settleRequest
    const pendingEntry = friendEntries.find(e => e.settleRequestStatus === 'pending') || null;
    const settleRequestStatus = pendingEntry ? 'pending' : (primaryBalanceEntry?.settleRequestStatus || null);
    const settleRequestedAt = pendingEntry?.settleRequestedAt || primaryBalanceEntry?.settleRequestedAt || null;
    const settleRequestedBy = pendingEntry?.settleRequestedBy || primaryBalanceEntry?.settleRequestedBy || null;
    const lastRemindedAt = friendEntries.find(e => e.lastRemindedAt)?.lastRemindedAt || primaryBalanceEntry?.lastRemindedAt || null;
    const balanceDocId = pendingEntry?.id || primaryBalanceEntry?.id || null;

    // Backward-compat: description = most recent expense desc
    const description = expenseLinks.length > 0 ? expenseLinks[expenseLinks.length - 1].description : '';

    balancesWithDescriptions[otherUid] = {
      amount,
      description,
      expenseDate: oldestDate,
      expenseIds: eids,
      expenseLinks, // [{ expenseId, description }]
      balanceDocId,
      settleRequestStatus,
      settleRequestedAt,
      settleRequestedBy,
      lastRemindedAt,
      rawEntries: friendEntries,
    };
  }

  return balancesWithDescriptions;
};
