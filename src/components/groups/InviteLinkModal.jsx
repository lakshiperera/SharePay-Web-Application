// src/components/groups/InviteLinkModal.jsx
import React, { useState } from 'react';
import { Copy, Share2 } from 'lucide-react';

export const InviteLinkModal = ({ groupName, inviteLink, onDone }) => {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const handleWhatsAppShare = () => {
    const text = `Join my SharePay group "${groupName}"! ${inviteLink}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(whatsappUrl, '_blank');
  };

  const handleWebShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join my SharePay group',
          text: `Join "${groupName}" on SharePay!`,
          url: inviteLink,
        });
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Share error:', err);
        }
      }
    } else {
      // Fallback: copy to clipboard
      handleCopyLink();
    }
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0,0,0,0.5)',
      display: 'flex',
      alignItems: 'flex-end',
      zIndex: 1000,
    }}>
      <div style={{
        width: '100%',
        maxHeight: '90vh',
        background: 'var(--surface)',
        borderRadius: 'var(--radius-xl)',
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        padding: '32px 24px 24px',
        animation: 'slideUp 0.3s ease',
      }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <h2 style={{
            fontSize: '24px',
            fontWeight: 800,
            color: 'var(--text)',
            marginBottom: '8px',
          }}>
            Group Created! 🎉
          </h2>
          <p style={{
            fontSize: '14px',
            color: 'var(--text-muted)',
          }}>
            Share this link with members to invite them
          </p>
        </div>

        {/* Group Name Badge */}
        <div style={{
          background: 'var(--primary-light)',
          borderRadius: 'var(--radius-md)',
          padding: '10px 14px',
          fontSize: '15px',
          fontWeight: 700,
          color: 'var(--primary)',
          textAlign: 'center',
          marginBottom: '16px',
        }}>
          {groupName}
        </div>

        {/* Invite Link Box */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          background: 'var(--surface2)',
          border: '1.5px solid var(--border)',
          borderRadius: 'var(--radius-md)',
          padding: '12px 14px',
          marginBottom: '20px',
        }}>
          <span style={{
            flex: 1,
            fontSize: '13px',
            color: 'var(--text-muted)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {inviteLink}
          </span>
          <button
            onClick={handleCopyLink}
            style={{
              background: copied ? 'var(--accent-blue)' : 'var(--primary)',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 'var(--radius-sm)',
              padding: '6px 12px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              transition: 'all 0.2s ease',
              whiteSpace: 'nowrap',
            }}
            onMouseEnter={(e) => {
              if (!copied) {
                e.target.style.opacity = '0.9';
              }
            }}
            onMouseLeave={(e) => {
              if (!copied) {
                e.target.style.opacity = '1';
              }
            }}
          >
            <Copy size={14} />
            <span>{copied ? 'Copied! ✓' : 'Copy'}</span>
          </button>
        </div>

        {/* Share Buttons */}
        <div style={{
          display: 'flex',
          gap: '10px',
          marginBottom: '16px',
        }}>
          <button
            onClick={handleWhatsAppShare}
            style={{
              flex: 1,
              height: '44px',
              background: '#25D366',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.target.style.opacity = '0.9';
              e.target.style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={(e) => {
              e.target.style.opacity = '1';
              e.target.style.transform = 'translateY(0)';
            }}
          >
            <span style={{ fontSize: '18px' }}>💬</span>
            WhatsApp
          </button>
          <button
            onClick={handleWebShare}
            style={{
              flex: 1,
              height: '44px',
              background: 'var(--accent-blue)',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.target.style.opacity = '0.9';
              e.target.style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={(e) => {
              e.target.style.opacity = '1';
              e.target.style.transform = 'translateY(0)';
            }}
          >
            <Share2 size={16} />
            Share Link
          </button>
        </div>

        {/* Done Button */}
        <button
          onClick={onDone}
          style={{
            width: '100%',
            height: '44px',
            background: 'transparent',
            color: 'var(--primary)',
            border: '1.5px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            fontSize: '15px',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.target.style.borderColor = 'var(--primary)';
            e.target.style.background = 'var(--primary-light)';
          }}
          onMouseLeave={(e) => {
            e.target.style.borderColor = 'var(--border)';
            e.target.style.background = 'transparent';
          }}
        >
          Done
        </button>
      </div>

      <style>{`
        @keyframes slideUp {
          from {
            transform: translateY(100%);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
      `}</style>
    </div>
  );
};
