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

/**
 * Registry of supported currencies for the currency picker.
 * Easily extensible — add new entries here to support more currencies.
 */
export const SUPPORTED_CURRENCIES = [
  { code: 'LKR', label: 'Sri Lankan Rupee',    symbol: 'Rs',  locale: 'en-LK' },
  { code: 'USD', label: 'US Dollar',            symbol: '$',   locale: 'en-US' },
  { code: 'EUR', label: 'Euro',                 symbol: '€',   locale: 'de-DE' },
  { code: 'GBP', label: 'British Pound',        symbol: '£',   locale: 'en-GB' },
  { code: 'INR', label: 'Indian Rupee',         symbol: '₹',   locale: 'en-IN' },
  { code: 'JPY', label: 'Japanese Yen',         symbol: '¥',   locale: 'ja-JP' },
  { code: 'CNY', label: 'Chinese Yuan',         symbol: '¥',   locale: 'zh-CN' },
  { code: 'SGD', label: 'Singapore Dollar',     symbol: 'S$',  locale: 'en-SG' },
  { code: 'MYR', label: 'Malaysian Ringgit',    symbol: 'RM',  locale: 'ms-MY' },
  { code: 'THB', label: 'Thai Baht',            symbol: '฿',   locale: 'th-TH' },
  { code: 'AUD', label: 'Australian Dollar',    symbol: 'A$',  locale: 'en-AU' },
  { code: 'CAD', label: 'Canadian Dollar',      symbol: 'C$',  locale: 'en-CA' },
  { code: 'AED', label: 'UAE Dirham',           symbol: 'د.إ', locale: 'ar-AE' },
];

/** Returns locale string for a given currency code, falls back to 'en-US' */
export const localeForCurrency = (code) =>
  SUPPORTED_CURRENCIES.find(c => c.code === code)?.locale ?? 'en-US';

/** Returns symbol for a given currency code, falls back to '$' or the code itself */
export const getCurrencySymbol = (code) =>
  SUPPORTED_CURRENCIES.find(c => c.code === code)?.symbol ?? code ?? 'Rs';

export const formatCurrency = (amount, currency) => {
  const selectedCurrency = currency || (typeof window !== 'undefined' ? localStorage.getItem('sharepay_currency') : null) || 'LKR';
  return new Intl.NumberFormat(localeForCurrency(selectedCurrency), {
    style: 'currency',
    currency: selectedCurrency,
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

// Unified category list — used for both groups (type) and expenses (category)
export const CATEGORIES = [
  { value: 'friends',       label: 'Friends',        emoji: '👫', color: '#FF6B6B' },
  { value: 'work',          label: 'Work',            emoji: '💼', color: '#54A0FF' },
  { value: 'food',          label: 'Food & Dining',   emoji: '🍔', color: '#FF9F43' },
  { value: 'hostel',        label: 'Hostel',          emoji: '🏫', color: '#FECA57' },
  { value: 'rent',          label: 'House/Rent',      emoji: '🏠', color: '#1DD1A1' },
  { value: 'transport',     label: 'Transport',       emoji: '🚗', color: '#48DBFB' },
  { value: 'entertainment', label: 'Entertainment',   emoji: '🎬', color: '#C44569' },
  { value: 'travel',        label: 'Travel',          emoji: '✈️', color: '#5F27CD' },
  { value: 'couple',        label: 'Couple',          emoji: '❤️', color: '#FF6B9D' },
  { value: 'party',         label: 'Party',           emoji: '🎉', color: '#00D2D3' },
  { value: 'event',         label: 'Event',           emoji: '📅', color: '#2ECC71' },
  { value: 'birthday',      label: 'Birthday',        emoji: '🎂', color: '#FF8C42' },
  { value: 'other',         label: 'Other',           emoji: '📦', color: '#C8D6E5' },
];

// Backwards-compat aliases
export const EXPENSE_CATEGORIES = CATEGORIES;
export const GROUP_TYPES = CATEGORIES;

export const GROUP_COLOURS = CATEGORIES.map(c => c.color);

/** Returns the category object for a given value (falls back to 'other') */
export const getCategoryInfo = (value) =>
  CATEGORIES.find(c => c.value === value) || CATEGORIES.find(c => c.value === 'other');

/** Auto-derives a consistent avatarColor from a category value */
export const colorFromCategory = (value) => getCategoryInfo(value).color;
