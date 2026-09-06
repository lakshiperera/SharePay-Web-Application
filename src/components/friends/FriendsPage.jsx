// src/components/friends/FriendsPage.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { getUserBalances } from '../../services/expenseService';
import { getUserById } from '../../services/userService';
import { getRemainingBalanceAmount } from '../../services/remainingBalanceService';
import { recordAutoSettlement } from '../../services/settlementService';
import { formatCurrency } from '../../utils/balanceCalculator';
import { Card, Avatar, Button, Spinner, EmptyState, PageHeader, Badge } from '../common/UI';
import { ExpenseLinks } from '../common/ExpenseLinks';

export const FriendsPage = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isMobile = useIsMobile();
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [autoSettledFriends, setAutoSettledFriends] = useState({});

  useEffect(() => {
    const load = async () => {
      try {
        const balances = await getUserBalances(currentUser.uid);
        const uids = Object.keys(balances);
        const users = await Promise.all(uids.map(uid => getUserById(uid)));

        const rbAmounts = await Promise.all(uids.map(uid => getRemainingBalanceAmount(currentUser.uid, uid)));
        const rbByUid = uids.reduce((acc, uid, idx) => ({ ...acc, [uid]: rbAmounts[idx] }), {});

        const autoSettleCandidates = uids.filter(uid => {
          const balance = balances[uid]?.amount || 0;
          const rbAmount = rbByUid[uid] || 0;
          return Math.abs(balance) > 0.01 && Math.sign(balance) === Math.sign(rbAmount);
        });

        const autoSettledResult = {};
        if (autoSettleCandidates.length > 0) {
          await Promise.all(autoSettleCandidates.map(async (uid) => {
            const balance = balances[uid]?.amount || 0;
            const rbAmount = rbByUid[uid] || 0;
            const amountToSettle = Math.min(Math.abs(balance), Math.abs(rbAmount));
            if (amountToSettle <= 0.01) return;

            const payerId = balance < 0 ? uid : currentUser.uid;
            const receiverId = balance < 0 ? currentUser.uid : uid;
            const result = await recordAutoSettlement({
              payerId,
              receiverId,
              amount: amountToSettle,
              note: 'Auto-settled with remaining balance',
            });
            if (result.autoSettled) {
              autoSettledResult[uid] = {
                type: 'blue',
                message: 'Auto Settled',
              };
            }
          }));
        }

        const finalBalances = Object.keys(autoSettledResult).length > 0
          ? await getUserBalances(currentUser.uid)
          : balances;

        const finalUids = Object.keys(finalBalances);
        const finalUsers = await Promise.all(finalUids.map(uid => getUserById(uid)));
        const list = finalUsers.filter(Boolean).map(u => ({
          ...u,
          balance: finalBalances[u.id]?.amount || 0,
          expenseLinks: finalBalances[u.id]?.expenseLinks || [],
          settleRequestStatus: finalBalances[u.id]?.settleRequestStatus || null,
        }));
        setFriends(list.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)));
        setAutoSettledFriends(autoSettledResult);
      } finally {
        setLoading(false);
      }
    };
    if (currentUser) load();
  }, [currentUser]);

  return (
    <div style={{ paddingBottom: isMobile ? '100px' : '0px' }}>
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
              const isAutoSettled = Boolean(autoSettledFriends[f.id]);
              const autoMeta = autoSettledFriends[f.id] || {};
              const isPending = f.settleRequestStatus === 'pending';
              return (
                <Card key={f.id} onClick={() => navigate(`/friends/${f.id}`)} style={{ padding: 'var(--space-lg)', borderLeft: `3px solid ${f.balance > 0 ? 'var(--primary)' : 'var(--danger)'}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-lg)', marginBottom: '10px' }}>
                    <Avatar name={f.name} color={f.avatarColor} size={42} />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <p style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text)', margin: 0 }}>{f.name}</p>
                        {isPending && (
                          <Badge color="#EA580C" bg="#FFF7ED">Pending</Badge>
                        )}
                      </div>
                      {isAutoSettled && (
                        <p style={{ fontSize: '12px', color: '#2196F3', fontWeight: 600, marginTop: '4px' }}>
                          {autoMeta.message}
                        </p>
                      )}
                      <ExpenseLinks
                        expenseLinks={f.expenseLinks || []}
                        totalAmount={f.balance}
                        color={f.balance > 0 ? 'var(--primary)' : 'var(--danger)'}
                        showTotal={true}
                      />
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      {settled ? (
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>Settled Up</p>
                      ) : (
                        <>
                          <p style={{
                            fontWeight: 800, fontSize: '15px',
                            color: isAutoSettled ? '#2196F3' : (owesMe ? 'var(--primary)' : 'var(--danger)'),
                          }}>
                            {isAutoSettled ? 'Auto Settled' : formatCurrency(Math.abs(f.balance))}
                          </p>
                          {!isAutoSettled && (
                            <p style={{ fontSize: '11px', color: owesMe ? 'var(--primary)' : 'var(--danger)', fontWeight: 600 }}>
                              {owesMe ? 'Owes You' : 'You Owe'}
                            </p>
                          )}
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
