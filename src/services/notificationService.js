// src/services/notificationService.js
import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, orderBy, serverTimestamp, writeBatch, limit, Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';

/**
 * Notification types:
 *   'settle_reminder'  – debtor was reminded by creditor
 *   'settle_request'   – debtor sent a settle request to creditor
 *   'settle_confirmed' – debtor's payment was confirmed by creditor
 *   'member_added'     – a member was added to a group
 *   'member_removed'   – a member was removed from a group
 *   'group_settle_all' – all balances in a group were settled
 */

// ─── Create Notification ──────────────────────────────────────────────────────
export const createNotification = async ({
  recipientUid,
  type,
  message,
  relatedGroupId = null,
  relatedExpenseId = null,
  relatedBalanceId = null,
  senderUid = null,
  senderName = null,
  recipientName = null,
  amount = null,
  currency = 'LKR',
  reminderCount = 1,
  originalRequestedAt = null,
  isAutomatic = false,
}) => {
  return addDoc(collection(db, 'notifications'), {
    recipientUid,
    type,
    message,
    relatedGroupId,
    relatedExpenseId,
    relatedBalanceId,
    senderUid,
    senderName,
    recipientName,
    amount,
    currency,
    reminderCount,
    originalRequestedAt: originalRequestedAt || serverTimestamp(),
    isAutomatic,
    read: false,
    createdAt: serverTimestamp(),
  });
};

// ─── Get Notifications for User ───────────────────────────────────────────────
export const getNotificationsForUser = async (uid, limitCount = 50) => {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', uid)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => {
      const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
      const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
      return timeB - timeA;
    });
    return list.slice(0, limitCount);
  } catch (err) {
    console.error('Error fetching notifications for user:', err);
    return [];
  }
};

// ─── Get Sent Notifications for User (Sent Emails / Reminders) ────────────────
export const getSentNotificationsForUser = async (uid, limitCount = 50) => {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('senderUid', '==', uid)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => {
      const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
      const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
      return timeB - timeA;
    });
    return list.slice(0, limitCount);
  } catch (err) {
    console.error('Error fetching sent notifications for user:', err);
    return [];
  }
};

// ─── Get Unread Notification Count ───────────────────────────────────────────
export const getUnreadNotificationCount = async (uid) => {
  const q = query(
    collection(db, 'notifications'),
    where('recipientUid', '==', uid),
    where('read', '==', false)
  );
  const snap = await getDocs(q);
  return snap.size;
};

// ─── Mark Notification as Read ────────────────────────────────────────────────
export const markNotificationRead = async (notificationId) => {
  await updateDoc(doc(db, 'notifications', notificationId), { read: true });
};

// ─── Mark All Notifications as Read ──────────────────────────────────────────
export const markAllNotificationsRead = async (uid) => {
  const q = query(
    collection(db, 'notifications'),
    where('recipientUid', '==', uid),
    where('read', '==', false)
  );
  const snap = await getDocs(q);
  if (snap.empty) return;
  const batch = writeBatch(db);
  snap.docs.forEach(d => batch.update(d.ref, { read: true }));
  await batch.commit();
};

// ─── Helper: Get Ordinal Suffix ───────────────────────────────────────────────
export const getOrdinalSuffix = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

// ─── Convenience senders ──────────────────────────────────────────────────────

/**
 * Notify creditor that debtor sent a settle request
 */
export const notifySettleRequest = async ({
  debtorUid,
  creditorUid,
  amount,
  debtorName,
  creditorName,
  balanceId = null,
  expenseId = null,
  groupId = null,
  currency = 'LKR',
}) => {
  const senderDisplayName = debtorName || 'Someone';
  const formattedAmount = amount ? `${currency} ${amount}` : 'a balance';
  return createNotification({
    recipientUid: creditorUid,
    recipientName: creditorName || null,
    senderUid: debtorUid,
    senderName: senderDisplayName,
    type: 'settle_request',
    message: `${senderDisplayName} requested to settle ${formattedAmount}.`,
    relatedBalanceId: balanceId || null,
    relatedExpenseId: expenseId || null,
    relatedGroupId: groupId || null,
    amount: amount ? parseFloat(amount) : null,
    currency,
  });
};

/**
 * Notify debtor that creditor confirmed settlement (Mark as Paid)
 */
export const notifySettleConfirmed = async ({
  creditorUid,
  debtorUid,
  amount,
  creditorName,
  debtorName,
  balanceId = null,
  expenseId = null,
  groupId = null,
  currency = 'LKR',
}) => {
  const senderDisplayName = creditorName || 'Someone';
  const formattedAmount = amount ? `${currency} ${amount}` : 'a balance';
  return createNotification({
    recipientUid: debtorUid,
    recipientName: debtorName || null,
    senderUid: creditorUid,
    senderName: senderDisplayName,
    type: 'settle_confirmed',
    message: `${senderDisplayName} confirmed your payment of ${formattedAmount}.`,
    relatedBalanceId: balanceId || null,
    relatedExpenseId: expenseId || null,
    relatedGroupId: groupId || null,
    amount: amount ? parseFloat(amount) : null,
    currency,
  });
};

/**
 * Notify debtor that creditor sent a reminder (with reminder count incrementing)
 */
export const notifySettleReminder = async ({
  creditorUid,
  debtorUid,
  amount,
  creditorName,
  debtorName,
  balanceId = null,
  expenseId = null,
  groupId = null,
  currency = 'LKR',
  originalRequestedAt = null,
  isAutomatic = false,
}) => {
  const senderDisplayName = creditorName || 'Someone';

  // Look up existing unread reminder for this balanceId + debtorUid pair
  if (balanceId) {
    try {
      const q = query(
        collection(db, 'notifications'),
        where('recipientUid', '==', debtorUid),
        where('relatedBalanceId', '==', balanceId),
        where('type', '==', 'settle_reminder'),
        where('read', '==', false)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const existingDoc = snap.docs[0];
        const prevCount = existingDoc.data().reminderCount || 1;
        const newCount = prevCount + 1;
        const origReqAt = existingDoc.data().originalRequestedAt || originalRequestedAt || existingDoc.data().createdAt;

        await updateDoc(existingDoc.ref, {
          reminderCount: newCount,
          createdAt: serverTimestamp(),
          amount: amount ? parseFloat(amount) : existingDoc.data().amount || null,
          currency: currency || existingDoc.data().currency || 'LKR',
          senderName: senderDisplayName,
          recipientName: debtorName || existingDoc.data().recipientName || null,
          originalRequestedAt: origReqAt,
          isAutomatic: isAutomatic || existingDoc.data().isAutomatic || false,
        });
        return existingDoc.ref;
      }
    } catch (err) {
      console.error('Error finding existing reminder doc:', err);
    }
  }

  const formattedAmount = amount ? `${currency} ${amount}` : 'a balance';
  return createNotification({
    recipientUid: debtorUid,
    recipientName: debtorName || null,
    senderUid: creditorUid,
    senderName: senderDisplayName,
    type: 'settle_reminder',
    message: `${senderDisplayName} reminded you to settle ${formattedAmount}.`,
    relatedBalanceId: balanceId || null,
    relatedExpenseId: expenseId || null,
    relatedGroupId: groupId || null,
    amount: amount ? parseFloat(amount) : null,
    currency,
    reminderCount: 1,
    originalRequestedAt: originalRequestedAt || serverTimestamp(),
    isAutomatic,
  });
};

/**
 * Notify group members about a member being added
 */
export const notifyMemberAdded = async ({ groupId, groupName, addedUid, memberUids, adderName }) => {
  await Promise.all(
    memberUids
      .filter(uid => uid !== addedUid)
      .map(recipientUid =>
        createNotification({
          recipientUid,
          senderUid: addedUid,
          senderName: adderName || 'Someone',
          type: 'member_added',
          message: `${adderName || 'Someone'} was added to "${groupName || 'your group'}".`,
          relatedGroupId: groupId,
        })
      )
  );
};

/**
 * Notify group members about a member being removed
 */
export const notifyMemberRemoved = async ({ groupId, groupName, removedUid, memberUids, removerName }) => {
  await Promise.all(
    memberUids
      .filter(uid => uid !== removedUid)
      .map(recipientUid =>
        createNotification({
          recipientUid,
          senderUid: removedUid,
          senderName: removerName || 'A member',
          type: 'member_removed',
          message: `${removerName || 'A member'} was removed from "${groupName || 'your group'}".`,
          relatedGroupId: groupId,
        })
      )
  );
};
