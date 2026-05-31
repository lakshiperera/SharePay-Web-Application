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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {label && (
        <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-muted)' }}>
          {label}
        </label>
      )}

      {selectedUsers.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {selectedUsers.map(user => (
            <div key={user.id} style={{
              display: 'inline-flex', alignItems: 'center', gap: '8px',
              padding: '8px 10px', borderRadius: '20px', background: 'var(--bg-card2)',
              border: '1px solid var(--border)', fontSize: '13px', color: 'var(--text)',
            }}>
              <Avatar name={user.name} color={user.avatarColor} size={24} />
              <span>{user.name}</span>
              {onRemoveUser && !disabledRemoveIds.includes(user.id) && (
                <button
                  type="button"
                  onClick={() => onRemoveUser(user.id)}
                  style={{
                    border: 'none', background: 'transparent', color: 'var(--text-muted)',
                    cursor: 'pointer', fontSize: '16px', lineHeight: 1,
                  }}
                >
                  ×
                </button>
              )}
            </div>
          ))}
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

      {!loading && error && (
        <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{error}</div>
      )}
    </div>
  );
};
