// src/services/feedbackService.js
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Submit feedback or bug report to feedbackReports Firestore collection.
 * Schema: { uid, type: 'feedback', message, createdAt: serverTimestamp(), appVersion, status: 'new' }
 */
export const submitFeedback = async (uid, type = 'feedback', message) => {
  const reportsRef = collection(db, 'feedbackReports');
  const docRef = await addDoc(reportsRef, {
    uid,
    type,
    message: message.trim(),
    appVersion: '1.0.0',
    status: 'new',
    createdAt: serverTimestamp(),
  });
  return docRef.id;
};
