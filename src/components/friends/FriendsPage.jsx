// src/components/friends/FriendsPage.jsx
import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { getUserBalances } from '../../services/expenseService';
import { getUserById, searchUsersByQuery } from '../../services/userService';
import { getUserGroups } from '../../services/groupService';
import { getRemainingBalanceAmount } from '../../services/remainingBalanceService';
import { recordAutoSettlement } from '../../services/settlementService';
import { formatCurrency } from '../../utils/balanceCalculator';
import { Card, Avatar, Spinner, EmptyState, PageHeader, Badge } from '../common/UI';
import { ExpenseLinks } from '../common/ExpenseLinks';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Search, X } from 'lucide-react';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Merge two friend arrays by id, preferring the one with balance data */
const mergeFriends = (withBalance, extra) => {
  const map = new Map();
  withBalance.forEach(f => map.set(f.id, f));
  extra.forEach(f => {
    if (!map.has(f.id)) map.set(f.id, f);
  });
  return Array.from(map.values());
};

// ─── FriendCard ───────────────────────────────────────────────────────────────
const FriendCard = ({ f, autoSettledFriends, navigate }) => {
  const owesMe = f.balance > 0;
  const settled = Math.abs(f.balance) < 0.01;
  const isAutoSettled = Boolean(autoSettledFriends[f.id]);
  const autoMeta = autoSettledFriends[f.id] || {};
  const isPending = f.settleRequestStatus === 'pending';
  return (
    <Card
      onClick={() => navigate(`/friends/${f.id}`)}
      style={{
        padding: 'var(--space-lg)',
        borderLeft: `3px solid ${
          settled ? 'var(--border)' : owesMe ? 'var(--primary)' : 'var(--danger)'
        }`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-lg)', marginBottom: '10px' }}>
        <Avatar name={f.name} color={f.avatarColor} size={42} />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <p style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text)', margin: 0 }}>{f.name}</p>
            {isPending && <Badge color="#EA580C" bg="#FFF7ED">Pending</Badge>}
          </div>
          {isAutoSettled && (
            <p style={{ fontSize: '12px', color: '#2196F3', fontWeight: 600, marginTop: '4px' }}>
              {autoMeta.message}
            </p>
          )}
          {(f.expenseLinks || []).length > 0 && (
            <ExpenseLinks
              expenseLinks={f.expenseLinks}
              totalAmount={f.balance}
              color={settled ? 'var(--text-muted)' : owesMe ? 'var(--primary)' : 'var(--danger)'}
              showTotal={true}
            />
          )}
          {f.source && (
            <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '3px' }}>
              {f.source}
            </p>
          )}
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
};

const SectionLabel = ({ label, color }) => (
  <p style={{
    fontSize: '12px', fontWeight: 700, letterSpacing: '0.06em',
    color, textTransform: 'uppercase', marginBottom: '6px', marginTop: '4px',
  }}>{label}</p>
);

// ─── FriendsPage ──────────────────────────────────────────────────────────────
export const FriendsPage = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isMobile = useIsMobile();

  // Balance-based friends (always loaded)
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [autoSettledFriends, setAutoSettledFriends] = useState({});

  // Extra friends from groups + expenses (lazy – loaded when showAll is first toggled)
  const [extraFriends, setExtraFriends] = useState([]);
  const [loadingExtra, setLoadingExtra] = useState(false);
  const extraLoaded = useRef(false);

  // UI state
  const [showAll, setShowAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null); // null = not searching
  const [searching, setSearching] = useState(false);

  // ── Load balance-based friends ──────────────────────────────────────────────
  useEffect(() => {
    const load = async () => {
      try {
        const balances = await getUserBalances(currentUser.uid);
        const uids = Object.keys(balances);
        const users = await Promise.all(uids.map(uid => getUserById(uid)));

        const rbAmounts = await Promise.all(
          uids.map(uid => getRemainingBalanceAmount(currentUser.uid, uid))
        );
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
              payerId, receiverId, amount: amountToSettle,
              note: 'Auto-settled with remaining balance',
            });
            if (result.autoSettled) {
              autoSettledResult[uid] = { type: 'blue', message: 'Auto Settled' };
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

  // ── Load extra friends (group members + expense participants) ───────────────
  const loadExtraFriends = async () => {
    if (extraLoaded.current || !currentUser) return;
    extraLoaded.current = true;
    setLoadingExtra(true);
    try {
      const knownIds = new Set(friends.map(f => f.id));
      knownIds.add(currentUser.uid);
      const extraIds = new Set();

      // 1. Co-members from all groups the user belongs to
      const groups = await getUserGroups(currentUser.uid);
      groups.forEach(g => {
        (g.memberIds || []).forEach(uid => {
          if (!knownIds.has(uid)) extraIds.add(uid);
        });
      });

      // 2. Participants from all expenses the user is part of
      const expSnap = await getDocs(
        query(
          collection(db, 'expenses'),
          where('participantIds', 'array-contains', currentUser.uid)
        )
      );
      expSnap.forEach(d => {
        (d.data().participantIds || []).forEach(uid => {
          if (!knownIds.has(uid)) extraIds.add(uid);
        });
      });

      if (extraIds.size === 0) return;

      const extraUsers = await Promise.all([...extraIds].map(uid => getUserById(uid)));
      const extra = extraUsers.filter(Boolean).map(u => ({
        ...u,
        balance: 0,
        expenseLinks: [],
        settleRequestStatus: null,
        source: 'via group / past expense',
      }));
      setExtraFriends(extra);
    } finally {
      setLoadingExtra(false);
    }
  };

  const handleShowAll = async (checked) => {
    setShowAll(checked);
    if (checked) await loadExtraFriends();
  };

  // ── Inline search against UserSearch's searchUsersByQuery ──────────────────
  // But we scope it: only show results already in allFriends list so the user
  // knows these are their actual connections, not random DB users.
  useEffect(() => {
    if (!searchQuery.trim()) { setSearchResults(null); return; }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const dbResults = await searchUsersByQuery(searchQuery.trim());
        const allIds = new Set([
          ...friends.map(f => f.id),
          ...extraFriends.map(f => f.id),
        ]);
        // Filter to only known connections (exclude self)
        const filtered = dbResults.filter(
          u => u.id !== currentUser.uid && allIds.has(u.id)
        );
        // Enrich with balance data from friends list
        const friendMap = new Map(friends.map(f => [f.id, f]));
        const extraMap = new Map(extraFriends.map(f => [f.id, f]));
        setSearchResults(
          filtered.map(u => friendMap.get(u.id) || extraMap.get(u.id) || u)
        );
      } catch { setSearchResults([]); }
      finally { setSearching(false); }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery, friends, extraFriends, currentUser]);

  // ── Derive display list ─────────────────────────────────────────────────────
  const allFriends = showAll ? mergeFriends(friends, extraFriends) : friends;

  const displayList = searchResults !== null ? searchResults : allFriends;

  const owesMeList  = displayList.filter(f => f.balance >  0.01);
  const youOweList  = displayList.filter(f => f.balance < -0.01);
  const settledList = (showAll || searchResults !== null)
    ? displayList.filter(f => Math.abs(f.balance) < 0.01)
    : [];

  const noResults = owesMeList.length === 0 && youOweList.length === 0 && settledList.length === 0;

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div style={{ paddingBottom: isMobile ? '100px' : '0px' }}>
      <PageHeader title="Friends" />
      <div style={{ padding: '16px' }}>

        {/* ── Search bar using UserSearch logic ── */}
        <div style={{ position: 'relative', marginBottom: '12px' }}>
          <Search
            size={16}
            style={{
              position: 'absolute', left: '12px', top: '50%',
              transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            placeholder="Search by name, email or phone…"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{
              width: '100%', height: '42px',
              paddingLeft: '36px', paddingRight: searchQuery ? '36px' : '12px',
              background: 'var(--surface2)', border: '1.5px solid var(--border)',
              borderRadius: 'var(--radius-md)', color: 'var(--text)',
              fontSize: '14px', fontFamily: 'var(--font)', outline: 'none',
            }}
            onFocus={e => {
              e.target.style.borderColor = 'var(--border-focus)';
              e.target.style.boxShadow = '0 0 0 3px var(--primary-glow)';
            }}
            onBlur={e => {
              e.target.style.borderColor = 'var(--border)';
              e.target.style.boxShadow = 'none';
            }}
          />
          {searchQuery && (
            <button
              onClick={() => { setSearchQuery(''); setSearchResults(null); }}
              style={{
                position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--text-muted)', display: 'flex', alignItems: 'center', padding: 0,
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* ── Show All checkbox ── */}
        {!searchQuery && (
          <label style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            fontSize: '13px', color: 'var(--text-muted)', marginBottom: '14px', cursor: 'pointer',
          }}>
            <input
              type="checkbox"
              checked={showAll}
              onChange={e => handleShowAll(e.target.checked)}
              style={{ accentColor: 'var(--primary)', width: '15px', height: '15px' }}
            />
            Show all (includes group members &amp; past transactions)
          </label>
        )}

        {/* ── Main content ── */}
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
            <Spinner size={32} color="var(--primary)" />
          </div>
        ) : searching ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
            <Spinner size={24} color="var(--primary)" />
          </div>
        ) : friends.length === 0 && !loadingExtra ? (
          <EmptyState emoji="🤝" title="No friends yet"
            subtitle="Add an expense with someone to see them here" />
        ) : searchResults !== null && searchResults.length === 0 ? (
          <EmptyState emoji="🔍" title="No friends found"
            subtitle={`No connections match "${searchQuery}"`} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>

            {/* Owes You */}
            {owesMeList.length > 0 && (
              <>
                <SectionLabel label={`Owes You (${owesMeList.length})`} color="var(--primary)" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                  {owesMeList.map(f => (
                    <FriendCard key={f.id} f={f} autoSettledFriends={autoSettledFriends} navigate={navigate} />
                  ))}
                </div>
              </>
            )}

            {/* You Owe */}
            {youOweList.length > 0 && (
              <>
                <SectionLabel label={`You Owe (${youOweList.length})`} color="var(--danger)" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                  {youOweList.map(f => (
                    <FriendCard key={f.id} f={f} autoSettledFriends={autoSettledFriends} navigate={navigate} />
                  ))}
                </div>
              </>
            )}

            {/* Settled / No-balance (only when showAll or searching) */}
            {settledList.length > 0 && (
              <>
                <SectionLabel label={`Settled Up (${settledList.length})`} color="var(--text-muted)" />
                {loadingExtra ? (
                  <div style={{ display: 'flex', justifyContent: 'center', padding: '20px' }}>
                    <Spinner size={20} color="var(--primary)" />
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {settledList.map(f => (
                      <FriendCard key={f.id} f={f} autoSettledFriends={autoSettledFriends} navigate={navigate} />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Loading extra while showAll is checked */}
            {loadingExtra && settledList.length === 0 && (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '20px' }}>
                <Spinner size={20} color="var(--primary)" />
              </div>
            )}

            {noResults && !loadingExtra && (
              <EmptyState emoji="🤝" title="No friends yet"
                subtitle="Add an expense with someone to see them here" />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
