// src/components/common/UI.jsx
import React from 'react';

// ─── Button ──────────────────────────────────────────────────────────────────
export const Button = ({
  children, variant = 'primary', size = 'md', loading, fullWidth, className = '', ...props
}) => {
  const styles = {
    base: {
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      gap: '8px', fontWeight: 600, borderRadius: '12px', transition: 'all 0.2s',
      cursor: loading || props.disabled ? 'not-allowed' : 'pointer',
      opacity: props.disabled ? 0.5 : 1,
      width: fullWidth ? '100%' : undefined,
      fontFamily: 'var(--font)',
      border: 'none',
    },
    size: {
      sm: { padding: '8px 16px', fontSize: '13px' },
      md: { padding: '12px 24px', fontSize: '15px' },
      lg: { padding: '16px 32px', fontSize: '16px' },
    },
    variant: {
      primary: { background: 'var(--primary)', color: '#fff' },
      danger: { background: 'var(--danger)', color: '#fff' },
      ghost: { background: 'var(--bg-card2)', color: 'var(--text-soft)' },
      outline: { background: 'transparent', color: 'var(--text)', border: '1px solid var(--border)' },
    },
  };
  const classNames = ['btn', `btn-${variant}`, `btn-${size}`, className].filter(Boolean).join(' ');
  return (
    <button className={classNames} style={{ ...styles.base, ...styles.size[size], ...styles.variant[variant] }} {...props}>
      {loading ? <Spinner size={16} /> : children}
    </button>
  );
};

// ─── Input ───────────────────────────────────────────────────────────────────
export const Input = ({ label, error, prefix, suffix, ...props }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
    {label && <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)' }}>{label}</label>}
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      {prefix && (
        <span style={{
          position: 'absolute', left: '14px', color: 'var(--text-muted)', fontSize: '14px', pointerEvents: 'none'
        }}>{prefix}</span>
      )}
      <input
        style={{
          width: '100%', padding: prefix ? '13px 14px 13px 36px' : '13px 14px',
          paddingRight: suffix ? '40px' : '14px',
          background: 'var(--bg-card2)', border: `1px solid ${error ? 'var(--danger)' : 'var(--border)'}`,
          borderRadius: '12px', color: 'var(--text)', fontSize: '15px',
          outline: 'none', transition: 'border-color 0.2s',
        }}
        {...props}
      />
      {suffix && (
        <span style={{ position: 'absolute', right: '14px', color: 'var(--text-muted)' }}>{suffix}</span>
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
      background: 'var(--bg-card)', borderRadius: 'var(--radius)',
      border: '1px solid var(--border)', padding: '16px',
      cursor: onClick ? 'pointer' : undefined,
      transition: 'all 0.2s',
      ...style,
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
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
        zIndex: 1000, display: 'flex', alignItems: 'flex-end',
        backdropFilter: 'blur(4px)',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--bg-card)', borderRadius: '24px 24px 0 0',
          width: '100%', maxHeight: '90vh', overflowY: 'auto',
          padding: '8px 0 24px',
          animation: 'fadeUp 0.25s ease',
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