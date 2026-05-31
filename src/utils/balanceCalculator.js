// src/utils/balanceCalculator.js

/**
 * Recalculates net balances between users.
 * Returns a map: { otherUserId: netAmount }
 * Positive = they owe me, Negative = I owe them
 */
export const recalculateBalances = (currentUid, creditorEntries, debtorEntries) => {
  const netMap = {}; // { uid: netAmount }

  // People owe ME
  creditorEntries.forEach(({ debtorId, amount }) => {
    netMap[debtorId] = (netMap[debtorId] || 0) + amount;
  });

  // I owe people
  debtorEntries.forEach(({ creditorId, amount }) => {
    netMap[creditorId] = (netMap[creditorId] || 0) - amount;
  });

  return netMap; // positive = they owe me, negative = I owe them
};

/**
 * Simplify debts using graph optimization.
 * Returns array of { from, to, amount } transactions needed.
 */
export const simplifyDebts = (balances) => {
  const entries = Object.entries(balances).map(([uid, amount]) => ({ uid, amount }));
  const creditors = entries.filter(e => e.amount > 0).sort((a, b) => b.amount - a.amount);
  const debtors = entries.filter(e => e.amount < 0).sort((a, b) => a.amount - b.amount);

  const transactions = [];
  let i = 0, j = 0;

  while (i < creditors.length && j < debtors.length) {
    const credit = creditors[i];
    const debt = debtors[j];
    const settleAmount = Math.min(credit.amount, -debt.amount);

    transactions.push({
      from: debt.uid,
      to: credit.uid,
      amount: parseFloat(settleAmount.toFixed(2)),
    });

    credit.amount -= settleAmount;
    debt.amount += settleAmount;

    if (Math.abs(credit.amount) < 0.01) i++;
    if (Math.abs(debt.amount) < 0.01) j++;
  }

  return transactions;
};

export const formatCurrency = (amount, currency = 'LKR') => {
  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(Math.abs(amount));
};

export const getInitials = (name = '') => {
  return name
    .split(' ')
    .map(w => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
};

export const EXPENSE_CATEGORIES = [
  { value: 'food', label: 'Food & Drink', emoji: '🍔' },
  { value: 'transport', label: 'Transport', emoji: '🚗' },
  { value: 'shopping', label: 'Shopping', emoji: '🛍️' },
  { value: 'entertainment', label: 'Entertainment', emoji: '🎬' },
  { value: 'utilities', label: 'Utilities', emoji: '💡' },
  { value: 'accommodation', label: 'Accommodation', emoji: '🏠' },
  { value: 'travel', label: 'Travel', emoji: '✈️' },
  { value: 'health', label: 'Health', emoji: '💊' },
  { value: 'other', label: 'Other', emoji: '📦' },
];

export const GROUP_TYPES = [
  { value: 'trip', label: 'Trip', emoji: '✈️' },
  { value: 'home', label: 'Home', emoji: '🏠' },
  { value: 'apartment', label: 'Apartment', emoji: '🏢' },
  { value: 'hostel', label: 'Hostel', emoji: '🏫' },
  { value: 'work', label: 'Work', emoji: '💼' },
  { value: 'dining', label: 'Dining', emoji: '🍽️' },
  { value: 'event', label: 'Event', emoji: '🎉' },
  { value: 'other', label: 'Other', emoji: '👥' },
];

export const GROUP_COLOURS = [
  '#FF6B6B', '#FF9F43', '#FECA57', '#48DBFB', '#1DD1A1',
  '#00D2D3', '#5F27CD', '#C8D6E5', '#54A0FF', '#2ECC71',
];
