// src/components/friends/FriendsPage.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getUserBalances } from '../../services/expenseService';
import { getUserById, searchUsersByEmail } from '../../services/userService';
import { formatCurrency } from '../../utils/balanceCalculator';
import { Card, Avatar, Button, Spinner, EmptyState, PageHeader } from '../common/UI';

export const FriendsPage = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const balances = await getUserBalances(currentUser.uid);
        const uids = Object.keys(balances);
        const users = await Promise.all(uids.map(uid => getUserById(uid)));
        const list = users.filter(Boolean).map(u => ({
          ...u, balance: balances[u.id] || 0,
        }));
        setFriends(list.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)));
      } finally {
        setLoading(false);
      }
    };
    if (currentUser) load();
  }, [currentUser]);

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader title="Friends" />
      <div style={{ padding: '16px' }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
            <Spinner size={32} color="var(--primary)" />
          </div>
        ) : friends.length === 0 ? (
          <EmptyState emoji="🤝" title="No friends yet"
            subtitle="Add an expense with someone to see them here" />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {friends.map(f => {
              const owesMe = f.balance > 0;
              const settled = Math.abs(f.balance) < 0.01;
              return (
                <Card key={f.id} onClick={() => navigate(`/friends/${f.id}`)} style={{ padding: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Avatar name={f.name} color={f.avatarColor} size={44} />
                    <div style={{ flex: 1 }}>
                      <p style={{ fontWeight: 700, fontSize: '15px' }}>{f.name}</p>
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {f.email || f.phone}
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      {settled ? (
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>settled up</p>
                      ) : (
                        <>
                          <p style={{
                            fontWeight: 800, fontSize: '16px',
                            color: owesMe ? 'var(--primary)' : 'var(--danger)',
                          }}>
                            {formatCurrency(f.balance)}
                          </p>
                          <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                            {owesMe ? 'owes you' : 'you owe'}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
