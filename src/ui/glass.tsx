import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export const formatVnd = (n: number, masked = false): string =>
  masked ? '••••••' : `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;

export const formatCompact = (n: number, masked = false): string => {
  if (masked) return '••••';
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)} tỷ`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2).replace(/\.00$/, '')} tr`;
  return `${sign}${new Intl.NumberFormat('vi-VN').format(Math.round(abs))}`;
};

export const GlassPanel: React.FC<{
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
  divided?: boolean;
}> = ({ children, className = '', padded = false, divided = false }) => (
  <div className={`lg-glass ${padded ? 'lg-glass-pad' : ''} ${divided ? 'lg-divide-y' : ''} ${className}`}>
    {children}
  </div>
);

export const SectionLabel: React.FC<{
  children: React.ReactNode;
  action?: React.ReactNode;
}> = ({ children, action }) => (
  <div className="flex items-center justify-between px-1 mb-2">
    <h2 className="text-[12.5px] font-semibold tracking-[0.04em] text-[var(--fg-muted)] inline-flex items-center gap-2">
      <span className="sm-section-dot" aria-hidden="true" />
      <span>{children}</span>
    </h2>
    {action}
  </div>
);

export const Row: React.FC<{
  icon?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
}> = ({ icon, title, subtitle, trailing, onClick }) => {
  const inner = (
    <>
      {icon && <div className="shrink-0">{icon}</div>}
      <div className="min-w-0 flex-1">
        <div className="text-[14.5px] font-semibold text-[var(--fg)] truncate">{title}</div>
        {subtitle && <div className="text-[12px] text-[var(--fg-muted)] truncate mt-0.5">{subtitle}</div>}
      </div>
      {trailing && <div className="shrink-0 text-right">{trailing}</div>}
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="lg-row">
        {inner}
      </button>
    );
  }
  return <div className="lg-row">{inner}</div>;
};

export const GlassButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'clear' | 'danger';
    size?: 'sm' | 'md';
  }
> = ({ variant = 'clear', size = 'md', className = '', ...props }) => (
  <button
    type="button"
    className={`lg-btn ${size === 'sm' ? 'lg-btn-sm' : ''} ${
      variant === 'primary' ? 'lg-btn-primary' : variant === 'danger' ? 'lg-btn-danger' : 'lg-btn-clear'
    } ${className}`}
    {...props}
  />
);

export function GlassTabs<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className = '',
}: {
  value: T;
  onChange: (next: T) => void;
  options: { value: T; label: string }[];
  ariaLabel: string;
  className?: string;
}) {
  const activeIndex = Math.max(0, options.findIndex(opt => opt.value === value));
  const prevIndexRef = useRef(activeIndex);
  const [traveling, setTraveling] = useState(false);

  useEffect(() => {
    if (prevIndexRef.current !== activeIndex) {
      prevIndexRef.current = activeIndex;
      setTraveling(true);
      const timer = setTimeout(() => setTraveling(false), 380);
      return () => clearTimeout(timer);
    }
  }, [activeIndex]);

  return (
    <div
      className={`lg-tabs ${className}`}
      role="group"
      aria-label={ariaLabel}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.length > 0 && (
        <span
          aria-hidden="true"
          className="lg-tabs-lens"
          style={{
            width: `calc((100% - 6px) / ${options.length})`,
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        >
          <span className="lg-tabs-lens-body" data-traveling={traveling || undefined} />
        </span>
      )}
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          className="lg-tab"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export const Sheet: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, onClose, children }) => {
  if (!open) return null;
  const content = (
    <div className="lg-sheet-overlay sm-dialog-backdrop" onClick={onClose}>
      <div
        className="lg-sheet"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="sm-sheet-grabber" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-[var(--glass-border-outer)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="sm-seal-dot shrink-0" aria-hidden="true" />
            <h3 className="text-[17px] font-bold tracking-[-0.015em] text-[var(--fg)] truncate">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-[var(--glass-well)] border border-[var(--glass-border-outer)] flex items-center justify-center text-[var(--fg-muted)] shrink-0 active:scale-95 transition-transform"
          >
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <GlassPanel padded className="text-center py-8 space-y-2.5">
    <div className="w-12 h-12 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)] text-[var(--fg-muted)] mx-auto flex items-center justify-center">
      {icon}
    </div>
    <p className="text-[14.5px] font-semibold text-[var(--fg)]">{title}</p>
    {description && <p className="text-[12.5px] text-[var(--fg-muted)] max-w-xs mx-auto leading-relaxed">{description}</p>}
    {action && <div className="pt-2">{action}</div>}
  </GlassPanel>
);
