// src/components/dashboard/ActivityPage.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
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

  useEffect(() => {
    const load = async () => {
      try {
        const [exps, settlements] = await Promise.all([
          getUserExpenses(currentUser.uid),
          getUserSettlements(currentUser.uid),
        ]);

        const allItems = [
          ...exps.map(e => ({ ...e, _type: 'expense' })),
          ...settlements.map(s => ({ ...s, _type: 'settlement' })),
        ].sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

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
  }, [currentUser]);

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
      <Spinner size={32} color="var(--primary)" />
    </div>
  );

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader title="Activity" />
      <div style={{ padding: '16px' }}>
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
                        <p style={{ fontWeight: 700, fontSize: '14px', color: myNet > 0 ? 'var(--primary)' : 'var(--danger)' }}>
                          {myNet > 0 ? '+' : ''}{formatCurrency(myNet)}
                        </p>
                        <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{formatCurrency(item.amount)} total</p>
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
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          Settlement · {item.createdAt ? format(new Date(item.createdAt.seconds * 1000), 'MMM d, yyyy') : ''}
                        </p>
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
