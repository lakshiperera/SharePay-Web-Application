// src/components/dashboard/ActivityPage.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SlidersHorizontal, Receipt, ArrowLeftRight, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SingleExpenseLink } from '../common/ExpenseLinks';
import { getUserExpenses } from '../../services/expenseService';
import { getUserSettlements } from '../../services/settlementService';
import { getUserById } from '../../services/userService';
import { EXPENSE_CATEGORIES, formatCurrency } from '../../utils/balanceCalculator';
import { Card, Spinner, EmptyState, PageHeader, Badge } from '../common/UI';
import { format } from 'date-fns';

export const ActivityPage = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userMap, setUserMap] = useState({});
  const [sortBy, setSortBy] = useState('all');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const sortMenuRef = React.useRef(null);

  const sortOptions = [
    { value: 'all', label: 'All Activity', icon: null },
    { value: 'expenses', label: 'Expenses', icon: Receipt },
    { value: 'settlements', label: 'Settlements', icon: ArrowLeftRight },
    { value: 'autoSettled', label: 'Auto Settled', icon: ArrowLeftRight },
    { value: 'groups', label: 'Group Expenses', icon: Users },
    { value: 'newest', label: 'Newest First', icon: null },
    { value: 'oldest', label: 'Oldest First', icon: null },
    { value: 'highest', label: 'Highest Amount', icon: null },
    { value: 'lowest', label: 'Lowest Amount', icon: null },
  ];

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target)) {
        setShowSortMenu(false);
      }
    };
    if (showSortMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showSortMenu]);

  useEffect(() => {
    const load = async () => {
      try {
        const [exps, settlements] = await Promise.all([
          getUserExpenses(currentUser.uid),
          getUserSettlements(currentUser.uid),
        ]);

        let allItems = [
          ...exps.map(e => ({ ...e, _type: 'expense' })),
          ...settlements.map(s => ({ ...s, _type: 'settlement' })),
        ];

        // Apply type filter
        if (sortBy === 'expenses') {
          allItems = allItems.filter(item => item._type === 'expense');
        } else if (sortBy === 'settlements') {
          allItems = allItems.filter(item => item._type === 'settlement');
        } else if (sortBy === 'autoSettled') {
          allItems = allItems.filter(item => item._type === 'settlement' && item.autoSettled);
        } else if (sortBy === 'groups') {
          allItems = allItems.filter(item => item._type === 'expense' && item.groupId);
        }

        // Apply sort
        if (sortBy === 'oldest') {
          allItems.sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));
        } else if (sortBy === 'highest') {
          allItems.sort((a, b) => (b.amount || 0) - (a.amount || 0));
        } else if (sortBy === 'lowest') {
          allItems.sort((a, b) => (a.amount || 0) - (b.amount || 0));
        } else {
          allItems.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        }

        setItems(allItems);

        // Fetch users
        const uids = new Set();
        exps.forEach(e => { uids.add(e.paidBy); e.participantIds?.forEach(id => uids.add(id)); });
        settlements.forEach(s => { uids.add(s.payerId); uids.add(s.receiverId); });
        uids.delete(currentUser.uid);

        const users = await Promise.all([...uids].map(uid => getUserById(uid)));
        const map = {};
        users.filter(Boolean).forEach(u => { map[u.id] = u; });
        setUserMap(map);
      } finally {
        setLoading(false);
      }
    };
    if (currentUser) load();
  }, [currentUser, sortBy]);

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
      <Spinner size={32} color="var(--primary)" />
    </div>
  );

  const selectedOption = sortOptions.find(opt => opt.value === sortBy);

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader title="Activity" />
      <div style={{ padding: '16px' }}>
        {/* Sort Dropdown */}
        <div style={{ position: 'relative', marginBottom: '16px' }} ref={sortMenuRef}>
          <button
            onClick={() => setShowSortMenu(!showSortMenu)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--text)',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.target.style.background = 'var(--surface3)';
              e.target.style.borderColor = 'var(--primary)';
            }}
            onMouseLeave={(e) => {
              e.target.style.background = 'var(--surface2)';
              e.target.style.borderColor = 'var(--border)';
            }}
          >
            <SlidersHorizontal size={14} />
            <span>{selectedOption?.label || 'Sort'}</span>
          </button>

          {/* Dropdown Menu */}
          {showSortMenu && (
            <div style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              marginTop: '4px',
              zIndex: 10,
              boxShadow: 'var(--shadow-md)',
            }}>
              {sortOptions.map((option, idx) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.value}
                    onClick={() => {
                      setSortBy(option.value);
                      setShowSortMenu(false);
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      background: sortBy === option.value ? 'var(--primary-light)' : 'transparent',
                      color: sortBy === option.value ? 'var(--primary)' : 'var(--text)',
                      border: 'none',
                      fontSize: '13px',
                      fontWeight: 500,
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      borderBottom: idx < sortOptions.length - 1 ? '1px solid var(--border)' : 'none',
                      transition: 'all 0.2s ease',
                    }}
                    onMouseEnter={(e) => {
                      if (sortBy !== option.value) {
                        e.target.style.background = 'var(--surface2)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (sortBy !== option.value) {
                        e.target.style.background = 'transparent';
                      }
                    }}
                  >
                    {Icon && <Icon size={14} />}
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {items.length === 0 ? (
          <EmptyState emoji="📊" title="No activity yet" subtitle="Your expense history will appear here" />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {items.map(item => {
              if (item._type === 'expense') {
                const cat = EXPENSE_CATEGORIES.find(c => c.value === item.category);
                const myShare = item.splits?.[currentUser.uid] || 0;
                const iPaid = item.paidBy === currentUser.uid;
                const myNet = iPaid ? item.amount - myShare : -myShare;
                const payer = userMap[item.paidBy];
                return (
                  <Card key={item.id} onClick={() => navigate(`/expenses/${item.id}`)} style={{ padding: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: 42, height: 42, borderRadius: '12px',
                        background: 'var(--bg-card2)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px',
                      }}>{cat?.emoji || '📦'}</div>
                      <div style={{ flex: 1 }}>
                        <p style={{ fontWeight: 600, fontSize: '14px' }}>{item.description}</p>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {iPaid ? 'You paid' : `${payer?.name || 'Someone'} paid`}
                          {' · '}{item.createdAt ? format(new Date(item.createdAt.seconds * 1000), 'MMM d, yyyy') : ''}
                        </p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontWeight: 700, fontSize: '14px', color: myNet > 0 ? 'var(--primary)' : 'var(--danger)', ...(item.isSettled === true ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : {}) }}>
                          {myNet > 0 ? '+' : ''}{formatCurrency(myNet)}
                        </p>
                        <p style={{ fontSize: '11px', marginTop: '2px', ...(item.isSettled === true ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : { color: 'var(--text-muted)' }) }}>{formatCurrency(item.amount)} total</p>
                      </div>
                    </div>
                  </Card>
                );
              } else {
                // Settlement
                const other = item.direction === 'paid' ? userMap[item.receiverId] : userMap[item.payerId];
                return (
                  <Card key={item.id} style={{ padding: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: 42, height: 42, borderRadius: '12px',
                        background: item.direction === 'paid' ? 'rgba(255,71,87,0.1)' : 'rgba(29,185,84,0.1)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px',
                      }}>
                        {item.direction === 'paid' ? '💸' : '💰'}
                      </div>
                      <div style={{ flex: 1 }}>
                        <p style={{ fontWeight: 600, fontSize: '14px' }}>
                          {item.direction === 'paid' ? `You paid ${other?.name}` : `${other?.name} paid you`}
                        </p>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          {item.expenseId
                            ? <SingleExpenseLink expenseId={item.expenseId} color="var(--primary)" />
                            : null}
                          {item.createdAt ? `· ${format(new Date(item.createdAt.seconds * 1000), 'MMM d, yyyy')}` : ''}
                        </div>
                        {item.type === 'auto_plus_balance' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', padding: '4px 10px',
                              borderRadius: '999px', fontSize: '11px', fontWeight: 700,
                              color: 'var(--primary)', background: 'rgba(66, 153, 225, 0.12)', width: 'fit-content'
                            }}>
                              Auto Settle via Plus Balance
                            </span>
                            <span style={{ fontSize: '12px', color: 'var(--text)' }}>
                              initial {formatCurrency(item.initialAmount)} | +balance {formatCurrency(item.amount)} | {item.direction === 'paid' ? `you owes ${other?.name || 'them'}` : `${other?.name || 'they'} owes you`} {formatCurrency(item.netAmount)}
                            </span>
                          </div>
                        )}
                        {item.type === 'auto_netting' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', padding: '4px 10px',
                              borderRadius: '999px', fontSize: '11px', fontWeight: 700,
                              color: 'var(--primary)', background: 'rgba(66, 153, 225, 0.12)', width: 'fit-content'
                            }}>
                              Auto Settle via Netting
                            </span>
                            <span style={{ fontSize: '12px', color: 'var(--text)' }}>
                              {item.direction === 'paid' ? `You->${other?.name || 'them'}` : `${other?.name || 'they'}->You`} {formatCurrency(item.initialAmount)} | {item.direction === 'paid' ? `${other?.name || 'they'}->You` : `You->${other?.name || 'them'}`} {formatCurrency(item.amount)} | {item.direction === 'paid' ? `you owes ${other?.name || 'them'}` : `${other?.name || 'they'} owes you`} {formatCurrency(item.netAmount)}
                            </span>
                          </div>
                        )}
                        {item.autoSettled && item.type !== 'auto_plus_balance' && item.type !== 'auto_netting' && (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '4px 10px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: 700,
                            color: 'var(--primary)',
                            background: 'rgba(66, 153, 225, 0.12)',
                            marginTop: '6px',
                          }}>
                            Auto Settled
                          </span>
                        )}
                      </div>
                      <Badge
                        color={item.direction === 'paid' ? 'var(--danger)' : 'var(--primary)'}
                      >
                        {item.direction === 'paid' ? '-' : '+'}{formatCurrency(item.amount)}
                      </Badge>
                    </div>
                  </Card>
                );
              }
            })}
          </div>
        )}
      </div>
    </div>
  );
};
