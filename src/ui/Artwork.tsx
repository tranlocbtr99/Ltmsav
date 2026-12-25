import React from 'react';
import { TrendingUp, TrendingDown, PiggyBank, Trash2, Sparkles } from 'lucide-react';
import { formatCompact, formatVnd } from './glass';

/**
 * Metallic EMV chip + contactless waves (for LustreWallet & Home wallet cards).
 */
export const CardEmvChip: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 60 28"
    className={`h-6 w-auto shrink-0 ${className}`}
    fill="none"
  >
    <rect x="1" y="2" width="32" height="24" rx="5" fill="url(#emvGold)" stroke="rgba(255,255,255,0.65)" strokeWidth="1" />
    <path d="M1 10H12M1 18H12M22 10H33M22 18H33M12 2V26M22 2V26M12 14H22" stroke="rgba(120,76,8,0.42)" strokeWidth="1.1" />
    <path d="M41 9.5C43.2 12 43.2 16 41 18.5" stroke="rgba(255,255,255,0.82)" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M45 6.8C48.6 10.7 48.6 17.3 45 21.2" stroke="rgba(255,255,255,0.65)" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M49 4.5C54 9.7 54 18.3 49 23.5" stroke="rgba(255,255,255,0.45)" strokeWidth="1.7" strokeLinecap="round" />
    <defs>
      <linearGradient id="emvGold" x1="1" y1="2" x2="33" y2="26" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFF4C2" />
        <stop offset="0.48" stopColor="#F5C96B" />
        <stop offset="1" stopColor="#D49A2A" />
      </linearGradient>
    </defs>
  </svg>
);

/**
 * Layered editorial hero card backing for HomeScreen using /illustrations/overview-balance-mesh.svg.
 */
export const EditorialHeroCard: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`fg-hero-art ${className}`}>
    <img
      src="/illustrations/overview-balance-mesh.svg"
      alt=""
      aria-hidden="true"
      className="fg-hero-mesh"
    />
    <svg
      aria-hidden="true"
      viewBox="0 0 400 120"
      preserveAspectRatio="none"
      className="fg-hero-wave"
    >
      <path
        d="M0 78C68 42 132 104 210 66C282 32 342 84 400 54V120H0Z"
        fill="rgba(255,255,255,0.14)"
      />
      <path
        d="M0 96C80 62 152 114 236 82C306 54 358 96 400 76V120H0Z"
        fill="rgba(255,255,255,0.1)"
      />
    </svg>
    <div className="relative z-10">{children}</div>
  </div>
);

/**
 * Reusable illustrated banner header for Budgets, Debts, Loans, Reminders & Profile.
 */
export const EditorialBanner: React.FC<{
  imageSrc: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  accent?: string;
  right?: React.ReactNode;
}> = ({ imageSrc, eyebrow, title, subtitle, accent = 'rgba(15,23,42,0.55)', right }) => (
  <div className="fg-illus-banner" style={{ background: accent }}>
    <img src={imageSrc} alt="" aria-hidden="true" className="fg-illus-banner-img" />
    <div className="fg-illus-banner-scrim" />
    <div className="relative z-10 flex items-center justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-white/80">
            {eyebrow}
          </p>
        )}
        <h2 className="text-[17px] font-extrabold tracking-[-0.02em] text-white truncate mt-0.5">
          {title}
        </h2>
        {subtitle && (
          <p className="text-[12px] text-white/85 leading-snug mt-0.5 line-clamp-2">
            {subtitle}
          </p>
        )}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  </div>
);

/**
 * Illustrated empty state replacing flat empty icons.
 */
export const IllustratedEmptyState: React.FC<{
  imageSrc: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ imageSrc, title, description, action }) => (
  <div className="lg-glass rounded-[26px] p-6 text-center flex flex-col items-center gap-2.5">
    <div className="fg-empty-spotlight">
      <img src={imageSrc} alt="" aria-hidden="true" className="w-28 h-28 object-contain" />
    </div>
    <h3 className="text-[15px] font-bold text-[var(--fg)]">{title}</h3>
    {description && (
      <p className="text-[12.5px] text-[var(--fg-muted)] max-w-[260px] leading-relaxed">
        {description}
      </p>
    )}
    {action && <div className="pt-1">{action}</div>}
  </div>
);

const POT_SCENES = [
  { sky: 'linear-gradient(180deg,#1e3a8a 0%,#38bdf8 62%,#bae6fd 100%)', sun: '#fef08a', far: '#2563eb', mid: '#1d4ed8', near: '#0f172a' },
  { sky: 'linear-gradient(180deg,#064e3b 0%,#10b981 62%,#a7f3d0 100%)', sun: '#fef9c3', far: '#059669', mid: '#047857', near: '#022c22' },
  { sky: 'linear-gradient(180deg,#4c1d95 0%,#8b5cf6 60%,#fde68a 100%)', sun: '#fff1ad', far: '#6d28d9', mid: '#4c1d95', near: '#1e1b4b' },
  { sky: 'linear-gradient(180deg,#7c2d12 0%,#f97316 58%,#fed7aa 100%)', sun: '#fff7ed', far: '#ea580c', mid: '#c2410c', near: '#431407' },
];

/**
 * Scenic layered SVG mountain & sky card inspired by Fragma-UI SavingsPots.tsx.
 */
export const ScenicPotCard: React.FC<{
  index: number;
  name: string;
  currentAmount: number;
  targetAmount: number;
  deadline?: string;
  color: string;
  onDeposit: () => void;
  onDelete: () => void;
}> = ({ index, name, currentAmount, targetAmount, deadline, color, onDeposit, onDelete }) => {
  const scene = POT_SCENES[index % POT_SCENES.length];
  const pct = Math.min(100, Math.round((currentAmount / Math.max(1, targetAmount)) * 100));
  const remaining = Math.max(0, targetAmount - currentAmount);
  let monthlyHint = '';
  if (deadline && remaining > 0) {
    const days = Math.max(1, Math.ceil((Date.parse(deadline) - Date.now()) / 86_400_000));
    monthlyHint = `~${formatCompact(Math.ceil(remaining / Math.max(1, days / 30)))}/tháng`;
  }

  return (
    <div className="fg-scenic-pot">
      <div className="fg-scenic-art" style={{ background: scene.sky }}>
        <svg aria-hidden="true" viewBox="0 0 400 130" preserveAspectRatio="xMidYMid slice" className="w-full h-full">
          <circle cx="322" cy="38" r="30" fill="none" stroke="rgba(255,255,255,0.45)" strokeDasharray="2 5" strokeWidth="1.5" />
          <circle cx="322" cy="38" r="20" fill={scene.sun} />
          <circle cx="58" cy="24" r="1.6" fill="#fff" opacity="0.85" />
          <circle cx="134" cy="18" r="1.2" fill="#fff" opacity="0.7" />
          <circle cx="218" cy="30" r="1.8" fill="#fff" opacity="0.8" />
          <circle cx="272" cy="16" r="1.1" fill="#fff" opacity="0.65" />
          <path d="M0 92L68 62L134 84L212 42L274 72L346 46L400 74V130H0Z" fill={scene.far} opacity="0.78" />
          <path d="M0 106L96 74L168 98L258 64L332 92L400 78V130H0Z" fill={scene.mid} opacity="0.92" />
          <path d="M0 116L120 96L220 114L318 98L400 112V130H0Z" fill={scene.near} opacity="0.88" />
        </svg>
        <div className="fg-scenic-overlay">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/25 backdrop-blur-md text-white text-[10.5px] font-bold">
                <PiggyBank size={12} />
                <span>Hũ tiết kiệm</span>
              </div>
              <h3 className="text-[17px] font-extrabold text-white drop-shadow-sm truncate mt-1">
                {name}
              </h3>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/25 backdrop-blur-md border border-white/40 text-white text-[13px] font-extrabold tabular-nums">
              {pct}%
            </span>
          </div>
          {(deadline || monthlyHint) && (
            <p className="text-[11px] font-semibold text-white/90 drop-shadow-sm tabular-nums">
              {deadline ? `Mục tiêu: ${deadline}` : ''}
              {deadline && monthlyHint ? ' · ' : ''}
              {monthlyHint ? `Cần góp ${monthlyHint}` : ''}
            </p>
          )}
        </div>
      </div>

      <div className="p-3.5 space-y-2.5 bg-[var(--glass-surface-strong)]">
        <div className="fg-pot-bar">
          <div
            className="fg-pot-fill"
            style={{ width: `${Math.max(pct > 0 ? 4 : 0, pct)}%`, background: color }}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12.5px] text-[var(--fg-muted)] tabular-nums truncate">
            <strong className="text-[var(--fg)]">{formatVnd(currentAmount)}</strong> / {formatVnd(targetAmount)}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onDeposit}
              className="h-8 px-3 rounded-full text-[12px] font-bold text-white fg-press"
              style={{ background: color }}
            >
              + Góp
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Xóa hũ ${name}`}
              className="w-8 h-8 rounded-full bg-rose-500/12 flex items-center justify-center text-[var(--expense)] fg-press"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Atmospheric deep-glass 30-day cashflow forecast horizon card (inspired by Fragma-UI FrostForecast).
 */
export const ScenicForecastCard: React.FC<{
  minBalance: number;
  alertCount: number;
  onOpen: () => void;
}> = ({ minBalance, alertCount, onOpen }) => {
  const risky = alertCount > 0 || minBalance < 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="fg-forecast-art w-full text-left fg-press"
      style={{
        background: risky
          ? 'linear-gradient(125deg, #450a0a 0%, #9f1239 55%, #e11d48 100%)'
          : 'linear-gradient(125deg, #0b1930 0%, #1d4ed8 55%, #0ea5e9 100%)',
      }}
    >
      <svg aria-hidden="true" viewBox="0 0 360 88" preserveAspectRatio="none" className="absolute inset-0 w-full h-full opacity-35">
        <path
          d={risky ? 'M0 30C60 22 110 56 175 48C238 40 285 78 360 64' : 'M0 64C64 56 118 44 176 48C242 52 292 24 360 18'}
          stroke="#ffffff"
          strokeWidth="2.5"
          strokeDasharray="4 4"
          fill="none"
        />
        <circle cx="315" cy={risky ? '66' : '22'} r="26" fill="rgba(255,255,255,0.16)" />
      </svg>
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-white/80 inline-flex items-center gap-1">
            {risky ? <TrendingDown size={13} /> : <TrendingUp size={13} />}
            <span>Dự báo dòng tiền 30 ngày</span>
          </p>
          <p className="text-[19px] font-extrabold text-white tabular-nums tracking-[-0.02em] mt-0.5 truncate">
            Thấp nhất: {formatVnd(minBalance)}
          </p>
        </div>
        <span className="px-3 py-1.5 rounded-full bg-white/20 backdrop-blur-md border border-white/35 text-[11.5px] font-bold text-white shrink-0">
          {alertCount > 0 ? `${alertCount} cảnh báo` : 'An toàn →'}
        </span>
      </div>
    </button>
  );
};

/**
 * Illustrated AI Studio welcome strip using /illustrations/ai-finance-mascot.svg.
 */
export const AiMascotHeader: React.FC<{ providerBadge: string }> = ({ providerBadge }) => (
  <div className="fg-ai-hero">
    <img
      src="/illustrations/ai-finance-mascot.svg"
      alt=""
      aria-hidden="true"
      className="w-16 h-16 object-contain shrink-0 fg-mascot-float"
    />
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[14px] font-extrabold text-[var(--fg)] inline-flex items-center gap-1">
          <Sparkles size={14} style={{ color: 'var(--accent)' }} /> LTMsav AI Studio
        </span>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--glass-control)] border border-[var(--glass-border)] text-[var(--accent)]">
          {providerBadge}
        </span>
      </div>
      <p className="text-[11.5px] text-[var(--fg-muted)] leading-snug mt-0.5">
        Ghi bằng giọng nói, quét hóa đơn/biên lai CK, hoặc hỏi số liệu ví &amp; dự báo 30 ngày.
      </p>
    </div>
  </div>
);
