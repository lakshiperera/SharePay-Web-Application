// src/components/common/UserSearch.jsx
import React, { useEffect, useState } from 'react';
import { searchUsersByQuery } from '../../services/userService';
import { Avatar, Card, Input, Spinner } from './UI';

export const UserSearch = ({
  label = 'Search people',
  placeholder = 'Search by name, email or phone',
  selectedUsers = [],
  excludeIds = [],
  disabledRemoveIds = [],
  onSelectUser,
  onRemoveUser,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setError('');
      return;
    }

    const timer = setTimeout(() => {
      const search = async () => {
        setLoading(true);
        setError('');
        try {
          const users = await searchUsersByQuery(query.trim());
          const filtered = users.filter(user => !excludeIds.includes(user.id));
          setResults(filtered);
          if (filtered.length === 0) {
            setError('No user found. They must register before being added to a group.');
          }
        } catch (err) {
          console.error('UserSearch query failed', err);
          setError('Unable to search users');
        } finally {
          setLoading(false);
        }
      };
      search();
    }, 300);

    return () => clearTimeout(timer);
  }, [query, excludeIds]);

  const handleAddGhost = () => {
    if (!query.trim()) return;
    const isEmail = query.includes('@');
    const isPhone = /^[+]?[\d\s-]+$/.test(query.trim());
    
    const ghostId = isEmail 
      ? 'ghost:email:' + query.trim().toLowerCase()
      : (isPhone ? 'ghost:phone:' + query.trim().replace(/[^\d+]/g, '') : 'ghost:name:' + query.trim());
    
    const newGhost = {
      id: ghostId,
      name: isEmail ? query.split('@')[0] : query.trim(),
      email: isEmail ? query.trim() : null,
      phone: isPhone ? query.trim() : null,
      avatarColor: '#FF6B6B',
      isGhost: true
    };
    
    onSelectUser && onSelectUser(newGhost);
    setQuery('');
    setResults([]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {label && (
        <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-muted)' }}>
          {label}
        </label>
      )}

      {selectedUsers.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {selectedUsers.map(user => {
            const isGhostUser = user.isGhost || (user.id && (String(user.id).startsWith('ghost_') || String(user.id).startsWith('ghost:')));
            return (
              <div key={user.id} style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 10px',
                borderRadius: '20px',
                background: 'var(--bg-card2)',
                border: '1px solid var(--border)',
                fontSize: '13px',
                color: 'var(--text)',
              }}>
                <Avatar name={user.name} color={user.avatarColor} size={24} />
                <span>{user.name}</span>
                {isGhostUser && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const inviteText = `Join my SharePay group! Register here: ${window.location.origin}/register`;
                      navigator.clipboard.writeText(inviteText);
                      alert('Invite link copied to clipboard!');
                    }}
                    style={{
                      border: 'none',
                      background: 'var(--primary)',
                      color: 'white',
                      borderRadius: '10px',
                      padding: '2px 8px',
                      fontSize: '11px',
                      cursor: 'pointer',
                      fontWeight: 600,
                      marginLeft: '4px',
                    }}
                  >
                    Invite
                  </button>
                )}
                {onRemoveUser && !disabledRemoveIds.includes(user.id) && (
                  <button
                    type="button"
                    onClick={() => onRemoveUser(user.id)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      fontSize: '16px',
                      lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Input
        placeholder={placeholder}
        value={query}
        onChange={e => setQuery(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && e.preventDefault()}
      />

      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '12px' }}>
          <Spinner size={20} color="var(--primary)" />
        </div>
      )}

      {!loading && results.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {results.map(user => (
            <Card
              key={user.id}
              onClick={() => onSelectUser && onSelectUser(user)}
              style={{ cursor: 'pointer', padding: '12px' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Avatar name={user.name} color={user.avatarColor} size={36} />
                <div style={{ flex: 1 }}>
                  <p style={{ fontWeight: 700, margin: 0 }}>{user.name}</p>
                  <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
                    {user.email || user.phone || 'No contact info'}
                  </p>
                </div>
                <span style={{ color: 'var(--primary)', fontWeight: 700 }}>Add</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {!loading && query.trim() && results.length === 0 && (
        <Card
          onClick={handleAddGhost}
          style={{ cursor: 'pointer', padding: '12px', border: '1.5px dashed var(--primary)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'var(--primary-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '18px',
              color: 'var(--primary)',
              fontWeight: 700
            }}>
              +
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ fontWeight: 700, margin: 0 }}>Add "{query}"</p>
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
                Create a placeholder member for this group
              </p>
            </div>
            <span style={{ color: 'var(--primary)', fontWeight: 700 }}>Add</span>
          </div>
        </Card>
      )}

      {!loading && error && results.length > 0 && (
        <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{error}</div>
      )}
    </div>
  );
};
