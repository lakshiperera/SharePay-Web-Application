// src/components/common/ExpenseLinks.jsx
// Renders a list of expense descriptions as clickable links under a balance card.

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { formatCurrency } from '../../utils/balanceCalculator';

/**
 * ExpenseLinks — renders clickable expense name chips below a balance amount.
 *
 * Props:
 *   expenseLinks  [{ expenseId, description }]  — from getUserBalances()
 *   totalAmount   number                         — the net balance amount
 *   color         string                         — chip accent color (default primary)
 *   showTotal     bool                           — whether to show amount breakdown label
 */
export const ExpenseLinks = ({
  expenseLinks = [],
  totalAmount,
  color = 'var(--primary)',
  showTotal = false,
  hideLinks = false,
}) => {
  const navigate = useNavigate();
  if (!expenseLinks || expenseLinks.length === 0) return null;

  return (
    <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {showTotal && expenseLinks.length > 1 && totalAmount != null && (
        <p style={{
          fontSize: '11px',
          color: 'var(--text-muted)',
          marginBottom: '2px',
          fontStyle: 'italic',
        }}>
           from {expenseLinks.length} expense{expenseLinks.length !== 1 ? 's' : ''}
        </p>
      )}
      {!hideLinks && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {expenseLinks.map(({ expenseId, description }) => (
            <span
              key={expenseId}
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/expenses/${expenseId}`);
              }}
              style={{
                fontSize: '12px',
                fontWeight: 500,
                color: color,
                cursor: 'pointer',
                textDecoration: 'none',
                transition: 'text-decoration 0.15s ease',
              }}
              onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
              onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}
              title={`View: ${description}`}
            >
              {description}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};



/**
 * SingleExpenseLink — for places where only one expenseId is stored (settlements, GroupDetail settle tab).
 * Fetches description lazily if not provided.
 */
export const SingleExpenseLink = ({
  expenseId,
  description,
  color = 'var(--primary)',
}) => {
  const navigate = useNavigate();
  const [desc, setDesc] = React.useState(description || '');

  React.useEffect(() => {
    if (!description && expenseId) {
      import('../../services/expenseService').then(m => {
        m.getExpense(expenseId).then(exp => {
          if (exp) setDesc(exp.description || '');
        }).catch(() => {});
      });
    }
  }, [expenseId, description]);

  if (!expenseId || !desc) return null;

  return (
    <span
      onClick={(e) => {
        e.stopPropagation();
        navigate(`/expenses/${expenseId}`);
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '12px',
        fontWeight: 500,
        color: color,
        cursor: 'pointer',
        textDecoration: 'none',
        transition: 'text-decoration 0.15s ease',
        marginTop: '4px',
      }}
      onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
      onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}
      title={`View expense: ${desc}`}
    >
      {desc}
    </span>
  );
};

