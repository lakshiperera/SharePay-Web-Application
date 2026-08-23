// src/pages/InvitePage.jsx
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { CheckCircle2, UserPlus, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getInviteByToken, joinGroupViaInvite } from '../services/inviteService';
import { getUserById } from '../services/userService';
import { Avatar, Spinner } from '../components/common/UI';
import { auth } from '../services/firebase';

export const InvitePage = () => {
  const { token: paramToken } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  // Support token from route param OR query param (?invite=xxx)
  const queryToken = React.useMemo(() => {
    try {
      return new URLSearchParams(location.search).get('invite');
    } catch {
      return null;
    }
  }, [location.search]);
  const token = paramToken || queryToken || null;

  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState(false);
  const [creatorName, setCreatorName] = useState(null);
  const [freshName, setFreshName] = useState(null);

  useEffect(() => {
    const loadInvite = async () => {
      try {
        // Reload Firebase user to get fresh displayName
        if (auth.currentUser) {
          await auth.currentUser.reload();
          setFreshName(auth.currentUser.displayName || null);
        }

        const inviteData = await getInviteByToken(token);
        if (!inviteData) {
          setError('This invite link is invalid or expired');
          return;
        }
        setInvite(inviteData);

        if (inviteData.createdBy) {
          const creator = await getUserById(inviteData.createdBy);
          if (creator) setCreatorName(creator.name || creator.displayName || null);
        }
      } catch (err) {
        console.error('Error loading invite:', err);
        setError('Failed to load invite');
      } finally {
        setLoading(false);
      }
    };

    if (token) loadInvite();
  }, [token]);

  const handleJoinGroup = async () => {
    if (!currentUser?.uid) return;
    setJoining(true);
    try {
      const result = await joinGroupViaInvite(token, currentUser.uid, currentUser.displayName || currentUser.email);
      const groupId = result?.groupId || result?.id || null;
      // Add delay for Firestore consistency
      await new Promise(resolve => setTimeout(resolve, 1000));
      if (groupId) {
        navigate('/groups/' + groupId);
      } else {
        navigate('/groups');
      }
    } catch (err) {
      console.error('Error joining group:', err);
      setError(err?.message || 'Failed to join group');
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: 'var(--bg)' }}>
        <Spinner size={40} color="var(--primary)" />
      </div>
    );
  }

  if (error && !invite) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: 'var(--bg)', padding: 24 }}>
        <div style={{ maxWidth: 420, width: '100%', background: 'var(--surface)', borderRadius: 'var(--radius-xl)', padding: '40px 24px', textAlign: 'center', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border)' }}>
          <img src="/img/logo.png" alt="SharePay" style={{ height: 48, marginBottom: 20, objectFit: 'contain' }} />
          <h2 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)', marginBottom: 12 }}>Oops! 😕</h2>
          <p style={{ fontSize: 15, color: 'var(--text-muted)', marginBottom: 24, lineHeight: 1.6 }}>{error}</p>
          <button onClick={() => navigate('/groups')} style={{ background: 'var(--primary)', color: '#fff', border: 'none', borderRadius: 'var(--radius-md)', padding: '12px 24px', fontSize: 15, fontWeight: 600, cursor: 'pointer', width: '100%' }}>Go to My Groups</button>
        </div>
      </div>
    );
  }

  if (!invite) return null;

  if (joined) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: 'var(--bg)', padding: 24 }}>
        <div style={{ maxWidth: 420, width: '100%', background: 'var(--surface)', borderRadius: 'var(--radius-xl)', padding: '40px 24px', textAlign: 'center', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border)' }}>
          <div style={{ marginBottom: 20 }}>
            <CheckCircle2 size={64} color="var(--primary)" style={{ margin: '0 auto' }} />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)', marginBottom: 12 }}>You've joined {invite.groupName}! 🎉</h2>
          <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 20 }}>Redirecting to your groups...</p>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <Spinner size={28} color="var(--primary)" />
          </div>
        </div>
      </div>
    );
  }

  // Not logged in: show register / login options
  if (!currentUser) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: 'var(--bg)', padding: 24 }}>
        <div style={{ maxWidth: 420, width: '100%', background: 'var(--surface)', borderRadius: 'var(--radius-xl)', padding: '40px 24px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border)' }}>
          <img src="/img/logo.png" alt="SharePay" style={{ height: 48, margin: '0 auto 20px', display: 'block', objectFit: 'contain' }} />
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)', textAlign: 'center', marginBottom: 8 }}>You're invited!</h1>
          <p style={{ fontSize: 18, fontWeight: 700, color: 'var(--primary)', textAlign: 'center', marginBottom: 12 }}>{invite.groupName}</p>
          {creatorName && <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', marginBottom: 22 }}>Invited by {creatorName}</p>}

          <div style={{ display: 'grid', gap: 12 }}>
            <button onClick={() => navigate(`/register?invite=${token}`)} style={{ background: 'linear-gradient(135deg,#2196F3,#1976D2)', color: '#fff', border: 'none', borderRadius: '10px', padding: '12px 16px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
              <UserPlus size={16} />&nbsp; Create Account & Join
            </button>
            <button onClick={() => navigate(`/login?invite=${token}`)} style={{ background: 'linear-gradient(135deg,#4CAF50,#388E3C)', color: '#fff', border: 'none', borderRadius: '10px', padding: '12px 16px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
              <LogIn size={16} />&nbsp; Sign In & Join
            </button>
            <button onClick={() => navigate('/')} style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px 14px', fontSize: 14, cursor: 'pointer' }}>Maybe later</button>
          </div>
        </div>
      </div>
    );
  }

  // Logged in: show join confirmation
  const displayName = freshName || currentUser.displayName || currentUser.email || 'your account';

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: 'var(--bg)', padding: 24 }}>
      <div style={{ maxWidth: 420, width: '100%', background: 'var(--surface)', borderRadius: 'var(--radius-xl)', padding: '40px 24px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border)', textAlign: 'center' }}>
        <img src="/img/logo.png" alt="SharePay" style={{ height: 48, marginBottom: 20, objectFit: 'contain' }} />
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
          <Avatar size={64} name={currentUser.displayName || currentUser.email} />
        </div>
        <h2 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)', marginBottom: 6 }}>Join {invite.groupName}?</h2>
        <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 18 }}>Join as {currentUser.displayName || currentUser.email}</p>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
          <button onClick={handleJoinGroup} disabled={joining} style={{ background: 'linear-gradient(135deg,#4CAF50,#388E3C)', color: '#fff', border: 'none', borderRadius: '10px', padding: '12px 18px', fontSize: 15, fontWeight: 700, cursor: joining ? 'not-allowed' : 'pointer', minWidth: 160 }}>
            {joining ? <Spinner size={16} color="#fff" /> : `Join as ${displayName}`}
          </button>
          <button onClick={() => navigate('/groups')} style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px 18px', fontSize: 15, cursor: 'pointer' }}>Cancel</button>
        </div>
      </div>
    </div>
  );
};

export default InvitePage;
