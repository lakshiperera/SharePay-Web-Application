// src/pages/FriendDetailPage.jsx
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getUserById } from '../services/userService';
import { getUserExpenses, getUserBalances } from '../services/expenseService';
import { recordSettlement } from '../services/settlementService';
import { getRemainingBalanceAmount } from '../services/remainingBalanceService';
import { formatCurrency, EXPENSE_CATEGORIES } from '../utils/balanceCalculator';
import { Card, Avatar, Button, Spinner, EmptyState, Modal, PageHeader, Input } from '../components/common/UI';
import { ExpenseLinks } from '../components/common/ExpenseLinks';
import { format } from 'date-fns';
import toast from 'react-hot-toast';


export const FriendDetailPage = () => {
  const { id: friendId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [searchParams] = useSearchParams();
  
  const [friend, setFriend] = useState(null);
  const [balance, setBalance] = useState(0);
  const [remainingBalance, setRemainingBalance] = useState(0);
  const [expenseLinks, setExpenseLinks] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [settlingUp, setSettlingUp] = useState(false);
  const [showSettleModal, setShowSettleModal] = useState(searchParams.get('action') === 'settle');
  const [settleAmount, setSettleAmount] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        // Fetch friend data
        const friendData = await getUserById(friendId);
        if (!friendData) {
          toast.error('Friend not found');
          navigate('/friends');
          return;
        }
        setFriend(friendData);

        // Fetch balance and remaining balance
        const balances = await getUserBalances(currentUser.uid);
        const balanceData = balances[friendId] || { amount: 0 };
        setBalance(balanceData.amount || 0);
        setExpenseLinks(balanceData.expenseLinks || []);

        
        const rbAmount = await getRemainingBalanceAmount(currentUser.uid, friendId);
        setRemainingBalance(rbAmount);

        // Fetch all expenses involving current user
        const allExpenses = await getUserExpenses(currentUser.uid);
        // Filter for expenses involving both current user and this friend
        const sharedExpenses = allExpenses.filter(exp => 
          exp.participantIds.includes(friendId)
        ).sort((a, b) => new Date(b.date) - new Date(a.date));
        setExpenses(sharedExpenses);
      } catch (err) {
        console.error('Error loading friend details:', err);
        toast.error('Failed to load friend details');
      } finally {
        setLoading(false);
      }
    };

    if (currentUser && friendId) {
      load();
    }
  }, [currentUser, friendId, navigate]);

  const handleSettleUp = async () => {
    if (!settleAmount || isNaN(parseFloat(settleAmount))) {
      toast.error('Please enter a valid amount');
      return;
    }

    const amountPaid = parseFloat(settleAmount);
    if (amountPaid <= 0) {
      toast.error('Amount must be greater than 0');
      return;
    }

    try {
      setSettlingUp(true);
      // If balance is positive, friend owes current user (friend is payer)
      // If balance is negative, current user owes friend (currentUser is payer)
      const payerId = balance > 0 ? friendId : currentUser.uid;
      const receiverId = balance > 0 ? currentUser.uid : friendId;
      const exactOwed = Math.abs(balance);

      await recordSettlement({ payerId, receiverId, amount: amountPaid, exactOwed });
      toast.success('Settlement recorded!');
      setShowSettleModal(false);
      setSettleAmount('');
      
      // Refresh balance, remaining balance and expenses
      const balances = await getUserBalances(currentUser.uid);
      const balanceData = balances[friendId] || { amount: 0 };
      setBalance(balanceData.amount || 0);
      
      const rbAmount = await getRemainingBalanceAmount(currentUser.uid, friendId);
      setRemainingBalance(rbAmount);
      
      const allExpenses = await getUserExpenses(currentUser.uid);
      const sharedExpenses = allExpenses.filter(exp => 
        exp.participantIds.includes(friendId)
      ).sort((a, b) => new Date(b.date) - new Date(a.date));
      setExpenses(sharedExpenses);
    } catch (err) {
      console.error('Error settling up:', err);
      toast.error('Failed to settle up');
    } finally {
      setSettlingUp(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
        <Spinner size={32} color="var(--primary)" />
      </div>
    );
  }

  if (!friend) {
    return (
      <EmptyState 
        emoji="🤷" 
        title="Friend not found"
        subtitle="This friend no longer exists"
        action={<Button onClick={() => navigate('/friends')}>Back to Friends</Button>}
      />
    );
  }

  const owesMe = balance > 0;
  const settled = Math.abs(balance) < 0.01;

  return (
    <div style={{ paddingBottom: '100px' }}>
      <PageHeader 
        title={friend.name}
        onBack={() => navigate('/friends')}
      />

      <div style={{ padding: '16px' }}>
        {/* Friend Header */}
        <Card style={{ padding: '24px', textAlign: 'center', marginBottom: '20px' }}>
          <Avatar name={friend.name} color={friend.avatarColor} size={80} />
          <h2 style={{ fontSize: '22px', fontWeight: 800, marginTop: '16px', marginBottom: '4px' }}>
            {friend.name}
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '16px' }}>
            {friend.email || friend.phone}
          </p>

          {/* Balance Display */}
          {settled ? (
            <div style={{ 
              padding: '12px 16px', 
              background: '#F0F0F0', 
              borderRadius: '12px',
              marginBottom: '16px'
            }}>
              <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Settled up</p>
            </div>
          ) : (
            <div style={{ 
              padding: '12px 16px', 
              background: owesMe ? 'var(--primary)22' : 'var(--danger)22', 
              borderRadius: '12px',
              marginBottom: '16px'
            }}>
              <p style={{ color: owesMe ? 'var(--primary)' : 'var(--danger)', fontSize: '12px', marginBottom: '4px' }}>
                {owesMe ? 'OWES YOU' : 'YOU OWE'}
              </p>
              <p style={{ 
                color: owesMe ? 'var(--primary)' : 'var(--danger)', 
                fontSize: '28px', 
                fontWeight: 800,
                marginBottom: '4px'
              }}>
                {formatCurrency(Math.abs(balance))}
              </p>
              <ExpenseLinks
                expenseLinks={expenseLinks}
                totalAmount={balance}
                color={owesMe ? 'var(--primary)' : 'var(--danger)'}
                showTotal={expenseLinks.length > 1}
              />
              {Math.abs(remainingBalance) > 0.01 && (
                <p style={{ 
                  color: '#2196F3', 
                  fontSize: '12px', 
                  marginTop: '8px',
                  paddingTop: '8px',
                  borderTop: '1px solid rgba(33, 150, 243, 0.3)'
                }}>
                  Remaining Balance: {formatCurrency(Math.abs(remainingBalance))}
                </p>
              )}
            </div>
          )}


          {/* Settle Up Button */}
          {!settled && !owesMe && (
            <Button 
              onClick={() => {
                setSettleAmount(formatCurrency(Math.abs(balance)).replace(/[^\d.]/g, ''));
                setShowSettleModal(true);
              }}
              variant="danger"
              fullWidth
              style={{ marginBottom: '12px' }}
            >
              Settle Up
            </Button>
          )}
          <Button 
            onClick={() => navigate(`/expenses/new?friendId=${friendId}`)}
            variant="ghost"
            fullWidth
          >
            Add Expense
          </Button>
        </Card>

        {/* Shared Expenses */}
        <div>
          <h3 style={{ fontWeight: 700, marginBottom: '12px', fontSize: '15px' }}>
            Shared Expenses
          </h3>

          {expenses.length === 0 ? (
            <EmptyState 
              emoji="🧾" 
              title="No shared expenses"
              subtitle="Add an expense to start tracking"
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {expenses.map(exp => {
                const cat = EXPENSE_CATEGORIES.find(c => c.value === exp.category);
                const friendShare = exp.splits?.[friendId] || 0;
                const currentUserShare = exp.splits?.[currentUser.uid] || 0;

                return (
                  <Card 
                    key={exp.id} 
                    onClick={() => navigate(`/expenses/${exp.id}`)}
                    style={{ padding: '14px' }}
                  >
                    <div style={{ display: 'flex', gap: '12px' }}>
                      <div style={{ 
                        fontSize: '24px',
                        display: 'flex',
                        alignItems: 'center',
                        flexShrink: 0
                      }}>
                        {cat?.emoji || '📦'}
                      </div>
                      <div style={{ flex: 1 }}>
                        <p style={{ fontWeight: 600, fontSize: '14px' }}>{exp.description}</p>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                          {exp.paidBy === currentUser.uid 
                            ? `You paid ${formatCurrency(exp.amount)}` 
                            : `${friend.name} paid ${formatCurrency(exp.amount)}`
                          }
                        </p>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {format(new Date(exp.date), 'MMM d, yyyy')}
                        </p>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <p style={{ fontWeight: 700, fontSize: '14px', ...(exp.isSettled === true ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : {}) }}>
                          {formatCurrency(exp.paidBy === currentUser.uid ? currentUserShare : friendShare)}
                        </p>
                        <p style={{ 
                          fontSize: '11px', 
                          marginTop: '2px',
                          ...(exp.isSettled === true
                            ? { textDecoration: 'line-through', color: 'var(--text-muted)' }
                            : { color: exp.paidBy === currentUser.uid ? 'var(--danger)' : 'var(--primary)' }
                          )
                        }}>
                          {exp.paidBy === currentUser.uid ? 'you spent' : 'they spent'}
                        </p>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Settle Up Modal */}
      <Modal 
        open={showSettleModal} 
        onClose={() => {
          setShowSettleModal(false);
          setSettleAmount('');
        }}
        title="Settle Up"
      >
        <div style={{ paddingBottom: '20px' }}>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '16px' }}>
            {owesMe 
              ? `${friend.name} owes you ${formatCurrency(Math.abs(balance))}` 
              : `You owe ${friend.name} ${formatCurrency(Math.abs(balance))}`
            }
          </p>

          <Input
            type="number"
            label="Amount"
            placeholder="0.00"
            value={settleAmount}
            onChange={e => setSettleAmount(e.target.value)}
            step="0.01"
            min="0"
            inputMode="decimal"
            style={{ marginBottom: '8px' }}
          />

          {settleAmount && parseFloat(settleAmount) > Math.abs(balance) + 0.01 && (
            <p style={{ fontSize: '12px', color: '#2196F3', marginBottom: '16px' }}>
              💡 Paying more than owed will create a Remaining Balance
            </p>
          )}

          <div style={{ display: 'flex', gap: '12px' }}>
            <Button
              onClick={() => {
                setShowSettleModal(false);
                setSettleAmount('');
              }}
              variant="ghost"
              fullWidth
            >
              Cancel
            </Button>
            <Button
              onClick={handleSettleUp}
              loading={settlingUp}
              fullWidth
            >
              Confirm
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
