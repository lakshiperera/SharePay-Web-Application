// src/components/common/UI.jsx
import React from 'react';

// ─── Button ──────────────────────────────────────────────────────────────────
export const Button = ({
  children, variant = 'primary', size = 'md', loading, fullWidth, className = '', ...props
}) => {
  const styles = {
    base: {
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      gap: '8px', fontWeight: 700, borderRadius: 'var(--radius-md)', transition: 'all 0.2s ease',
      cursor: loading || props.disabled ? 'not-allowed' : 'pointer',
      opacity: props.disabled ? 0.5 : 1,
      width: fullWidth ? '100%' : undefined,
      fontFamily: 'var(--font)',
      border: 'none',
    },
    size: {
      sm: { padding: '10px 16px', fontSize: '13px' },
      md: { padding: '13px 24px', fontSize: '15px' },
      lg: { padding: '16px 32px', fontSize: '16px' },
    },
    variant: {
      primary: { 
        background: 'var(--primary)', 
        color: '#FFFFFF',
        boxShadow: '0 4px 12px var(--primary-glow)',
      },
      danger: { 
        background: 'var(--danger)', 
        color: '#FFFFFF',
        boxShadow: '0 4px 12px var(--danger-glow)',
      },
      ghost: { 
        background: 'transparent', 
        color: 'var(--text)', 
        border: '1px solid var(--border)',
      },
      outline: { 
        background: 'transparent', 
        color: 'var(--text)', 
        border: '1.5px solid var(--border)',
      },
    },
  };
  const classNames = ['btn', `btn-${variant}`, `btn-${size}`, className].filter(Boolean).join(' ');
  return (
    <button 
      className={classNames} 
      style={{ 
        ...styles.base, 
        ...styles.size[size], 
        ...styles.variant[variant],
      }}
      onMouseEnter={(e) => {
        if (!props.disabled && variant === 'primary') {
          e.target.style.background = 'var(--primary-dark)';
          e.target.style.transform = 'translateY(-1px)';
        }
        if (!props.disabled && variant === 'danger') {
          e.target.style.transform = 'translateY(-1px)';
        }
        if (!props.disabled && (variant === 'ghost' || variant === 'outline')) {
          e.target.style.borderColor = 'var(--primary)';
          e.target.style.color = 'var(--primary)';
          e.target.style.background = 'var(--primary-light)';
        }
      }}
      onMouseLeave={(e) => {
        if (variant === 'primary') {
          e.target.style.background = 'var(--primary)';
          e.target.style.transform = 'translateY(0)';
        }
        if (variant === 'danger') {
          e.target.style.transform = 'translateY(0)';
        }
        if (variant === 'ghost' || variant === 'outline') {
          e.target.style.borderColor = 'var(--border)';
          e.target.style.color = 'var(--text)';
          e.target.style.background = 'transparent';
        }
      }}
      {...props}
    >
      {loading ? <Spinner size={16} /> : children}
    </button>
  );
};

// ─── Input ───────────────────────────────────────────────────────────────────
export const Input = ({ label, error, prefix, suffix, ...props }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
    {label && <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>{label}</label>}
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      {prefix && (
        <span style={{
          position: 'absolute', left: '16px', color: 'var(--text-muted)', fontSize: '14px', pointerEvents: 'none'
        }}>{prefix}</span>
      )}
      <input
        style={{
          width: '100%', 
          height: '52px',
          padding: prefix ? '0 16px 0 48px' : '0 16px',
          paddingRight: suffix ? '48px' : '16px',
          background: 'var(--surface2)', 
          border: `1.5px solid ${error ? 'var(--danger)' : 'var(--border)'}`,
          borderRadius: 'var(--radius-md)', 
          color: 'var(--text)', 
          fontSize: '15px',
          outline: 'none', 
          transition: 'all 0.2s ease',
        }}
        onFocus={(e) => {
          e.target.style.borderColor = 'var(--border-focus)';
          e.target.style.boxShadow = '0 0 0 3px var(--primary-glow)';
        }}
        onBlur={(e) => {
          e.target.style.borderColor = error ? 'var(--danger)' : 'var(--border)';
          e.target.style.boxShadow = 'none';
        }}
        {...props}
      />
      {suffix && (
        <span style={{ position: 'absolute', right: '16px', color: 'var(--text-muted)' }}>{suffix}</span>
      )}
    </div>
    {error && <span style={{ fontSize: '12px', color: 'var(--danger)' }}>{error}</span>}
  </div>
);

// ─── Card ────────────────────────────────────────────────────────────────────
export const Card = ({ children, style = {}, onClick, ...props }) => (
  <div
    onClick={onClick}
    style={{
      background: 'var(--surface)',
      borderRadius: 'var(--radius-lg)',
      border: '1px solid var(--border)',
      padding: 'var(--space-lg)',
      cursor: onClick ? 'pointer' : undefined,
      transition: 'all 0.15s ease',
      ...style,
    }}
    onMouseEnter={(e) => {
      if (onClick) {
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = 'var(--shadow-md)';
        e.currentTarget.style.borderColor = 'var(--primary)';
      }
    }}
    onMouseLeave={(e) => {
      if (onClick) {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = 'var(--shadow-card)';
        e.currentTarget.style.borderColor = 'var(--border)';
      }
    }}
    {...props}
  >
    {children}
  </div>
);

// ─── Avatar ──────────────────────────────────────────────────────────────────
export const Avatar = ({ name = '', color, size = 40, src }) => {
  const initials = name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: color || 'var(--primary)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: size * 0.38, fontWeight: 700, color: '#fff',
      flexShrink: 0, overflow: 'hidden',
      border: '2px solid var(--border)',
    }}>
      {src ? <img src={src} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials}
    </div>
  );
};

// ─── Spinner ─────────────────────────────────────────────────────────────────
export const Spinner = ({ size = 24, color = 'currentColor' }) => (
  <div style={{
    width: size, height: size, border: `2px solid transparent`,
    borderTopColor: color, borderRadius: '50%',
    animation: 'spin 0.7s linear infinite', flexShrink: 0,
  }} />
);

// ─── Badge ───────────────────────────────────────────────────────────────────
export const Badge = ({ children, color = 'var(--primary)', bg }) => (
  <span style={{
    display: 'inline-flex', alignItems: 'center', gap: '4px',
    padding: '3px 10px', borderRadius: '20px', fontSize: '12px', fontWeight: 600,
    background: bg || `${color}22`, color,
  }}>{children}</span>
);

// ─── Divider ─────────────────────────────────────────────────────────────────
export const Divider = ({ label }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '8px 0' }}>
    <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
    {label && <span style={{ fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{label}</span>}
    <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
  </div>
);

// ─── Empty State ─────────────────────────────────────────────────────────────
export const EmptyState = ({ emoji = '📭', title, subtitle, action }) => (
  <div style={{ textAlign: 'center', padding: '48px 24px' }}>
    <div style={{ fontSize: '52px', marginBottom: '16px' }}>{emoji}</div>
    <div style={{ fontWeight: 700, fontSize: '18px', marginBottom: '8px' }}>{title}</div>
    {subtitle && <div style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '20px' }}>{subtitle}</div>}
    {action}
  </div>
);

// ─── Page Header ─────────────────────────────────────────────────────────────
export const PageHeader = ({ title, subtitle, right, back, onBack }) => (
  <div style={{
    display: 'flex', alignItems: 'center', gap: '12px',
    padding: '16px', borderBottom: '1px solid var(--border)',
    background: 'var(--bg)', position: 'sticky', top: 0, zIndex: 10,
  }}>
    {onBack && (
      <button onClick={onBack} style={{ color: 'var(--text)', padding: '4px' }}>
        ←
      </button>
    )}
    <div style={{ flex: 1 }}>
      <div style={{ fontWeight: 800, fontSize: '18px' }}>{title}</div>
      {subtitle && <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{subtitle}</div>}
    </div>
    {right}
  </div>
);

// ─── Modal ───────────────────────────────────────────────────────────────────
export const Modal = ({ open, onClose, title, children }) => {
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
        zIndex: 1000, display: 'flex', alignItems: 'flex-end',
        backdropFilter: 'blur(2px)',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--surface)', 
          borderRadius: '24px 24px 0 0',
          width: '100%', 
          maxHeight: '90vh', 
          overflowY: 'auto',
          padding: '8px 0 24px',
          animation: 'fadeUp 0.25s ease',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div style={{
          width: '40px', height: '4px', background: 'var(--border)',
          borderRadius: '2px', margin: '12px auto 20px',
        }} />
        {title && (
          <div style={{
            fontWeight: 800, fontSize: '18px', padding: '0 20px 16px',
            borderBottom: '1px solid var(--border)',
            color: 'var(--text)',
          }}>{title}</div>
        )}
        <div style={{ padding: '16px 20px 0' }}>{children}</div>
      </div>
    </div>
  );
};
// ─── Toast ──────────────────────────────────────────────────────────────────
export const Toast = ({ message, color = '#2ECC71', visible = false, autoClose = 3000 }) => {
  return (
    <div style={{
      position: 'fixed',
      bottom: '100px',
      left: '50%',
      transform: 'translateX(-50%)',
      background: color,
      color: 'white',
      padding: '12px 24px',
      borderRadius: '24px',
      fontWeight: 600,
      fontSize: '14px',
      zIndex: 9999,
      opacity: visible ? 1 : 0,
      transition: 'opacity 0.4s ease',
      pointerEvents: visible ? 'auto' : 'none',
      boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
      maxWidth: '90%',
      textAlign: 'center',
    }}>
      {message}
    </div>
  );
};