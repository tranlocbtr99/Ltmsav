import React from 'react';
import {
  TrendingUp,
  TrendingDown,
  PiggyBank,
  Trash2,
  Sparkles,
  Landmark,
  CreditCard,
  Wallet,
  Banknote,
  ShieldCheck,
} from 'lucide-react';
import { Account } from '../types';
import { formatCompact, formatVnd } from './glass';

/**
 * Metallic EMV chip + contactless waves (for LustreWallet & MetalBankCard).
 */
export const CardEmvChip: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 60 28"
    className={`h-6 w-auto shrink-0 ${className}`}
    fill="none"
  >
    <rect x="1" y="2" width="32" height="24" rx="5" fill="url(#emvGold)" stroke="rgba(255,255,255,0.68)" strokeWidth="1" />
    <path d="M1 10H12M1 18H12M22 10H33M22 18H33M12 2V26M22 2V26M12 14H22" stroke="rgba(120,76,8,0.45)" strokeWidth="1.1" />
    <path d="M41 9.5C43.2 12 43.2 16 41 18.5" stroke="rgba(255,255,255,0.86)" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M45 6.8C48.6 10.7 48.6 17.3 45 21.2" stroke="rgba(255,255,255,0.66)" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M49 4.5C54 9.7 54 18.3 49 23.5" stroke="rgba(255,255,255,0.45)" strokeWidth="1.7" strokeLinecap="round" />
    <defs>
      <linearGradient id="emvGold" x1="1" y1="2" x2="33" y2="26" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFF5C8" />
        <stop offset="0.48" stopColor="#F4C764" />
        <stop offset="1" stopColor="#C98A1F" />
      </linearGradient>
    </defs>
  </svg>
);

export function getBankCardArtwork(acc: Pick<Account, 'type' | 'name' | 'bankName'>): {
  texture: string;
  gradient: string;
  label: string;
} {
  const key = `${acc.bankName || ''} ${acc.name || ''}`.toLowerCase();
  if (acc.type === 'credit' || /techcom|tcb|hsbc|citi|amex|visa|master|jcb/.test(key)) {
    return {
      texture: '/art/card-metal-obsidian.jpg',
      gradient: 'linear-gradient(135deg, #0b0d14 0%, #1c1917 55%, #3f2f17 100%)',
      label: acc.type === 'credit' ? 'Tín dụng' : 'Ngân hàng',
    };
  }
  if (acc.type === 'cash' || /vietcombank|vcb|vpbank|vpb|ocb/.test(key)) {
    return {
      texture: '/art/card-metal-emerald.jpg',
      gradient: 'linear-gradient(135deg, #022c22 0%, #047857 58%, #0f766e 100%)',
      label: acc.type === 'cash' ? 'Tiền mặt' : 'Ngân hàng',
    };
  }
  if (acc.type === 'savings') {
    return {
      texture: '/art/card-metal-royal.jpg',
      gradient: 'linear-gradient(135deg, #2e1065 0%, #6d28d9 58%, #a855f7 100%)',
      label: 'Tiết kiệm',
    };
  }
  if (acc.type === 'wallet' || /momo|zalopay|shopeepay|vnpay|vtpay/.test(key)) {
    return {
      texture: '/art/card-metal-royal.jpg',
      gradient: 'linear-gradient(135deg, #500724 0%, #be185d 58%, #ec4899 100%)',
      label: 'Ví ĐT',
    };
  }
  return {
    texture: '/art/card-metal-royal.jpg',
    gradient: 'linear-gradient(135deg, #081c4c 0%, #1d4ed8 58%, #0284c7 100%)',
    label: 'Ngân hàng',
  };
}

const BankMiniIcon: React.FC<{ type: Account['type'] }> = ({ type }) => {
  if (type === 'bank') return <Landmark size={12} />;
  if (type === 'savings') return <PiggyBank size={12} />;
  if (type === 'credit') return <CreditCard size={12} />;
  if (type === 'wallet') return <Wallet size={12} />;
  return <Banknote size={12} />;
};

/**
 * Luxury brushed-metal bank card for HomeScreen carousel.
 */
export const MetalBankCard: React.FC<{
  account: Account;
  assetsHidden: boolean;
  onClick: () => void;
}> = ({ account, assetsHidden, onClick }) => {
  const art = getBankCardArtwork(account);
  const last4 = account.accountNumber ? account.accountNumber.replace(/\D/g, '').slice(-4) : '';
  return (
    <button
      type="button"
      onClick={onClick}
      className="lg-wallet-card fg-metal-card text-left text-white fg-press"
      style={{ background: art.gradient }}
    >
      <img src={art.texture} alt="" aria-hidden="true" className="fg-metal-tex" />
      <div className="fg-metal-foil" aria-hidden="true" />
      <div className="relative z-10 flex items-center justify-between gap-2">
        <CardEmvChip className="h-5" />
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/30 border border-white/25 backdrop-blur-md text-[9.5px] font-bold uppercase tracking-wider text-white/95">
          <BankMiniIcon type={account.type} />
          {art.label}
        </span>
      </div>
      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]">
          <span className="truncate">{account.name}</span>
          {last4 && <span className="tabular-nums shrink-0 opacity-85">••{last4}</span>}
        </div>
        <div className="text-[18px] font-extrabold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] tabular-nums tracking-tight mt-0.5 truncate">
          {formatVnd(account.balance, assetsHidden)}
        </div>
      </div>
    </button>
  );
};

/**
 * Grand editorial hero stage backed by bespoke 3D crystal/obsidian artwork.
 */
export const EditorialHeroCard: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`fg-grand-hero ${className}`}>
    <img
      src="/art/hero-wealth-obsidian.jpg"
      alt=""
      aria-hidden="true"
      className="fg-grand-hero-art hidden dark:block"
    />
    <img
      src="/art/hero-wealth-glacier.jpg"
      alt=""
      aria-hidden="true"
      className="fg-grand-hero-art block dark:hidden"
    />
    <div className="fg-grand-hero-scrim" aria-hidden="true" />
    <div className="fg-grand-hero-sheen" aria-hidden="true" />
    <div className="relative z-10">{children}</div>
  </div>
);

/**
 * Net Worth Crown card for AssetsScreen with Assets vs Liabilities ratio bar.
 */
export const NetWorthCrownCard: React.FC<{
  netWorth: number;
  totalAssets: number;
  investVal: number;
  totalDebt: number;
  assetsHidden: boolean;
}> = ({ netWorth, totalAssets, investVal, totalDebt, assetsHidden }) => {
  const denom = Math.max(1, totalAssets + totalDebt);
  const assetPct = Math.round((totalAssets / denom) * 100);
  const debtPct = Math.max(0, 100 - assetPct);
  return (
    <div className="fg-networth-crown">
      <img src="/art/hero-wealth-obsidian.jpg" alt="" aria-hidden="true" className="fg-grand-hero-art" />
      <div className="fg-grand-hero-scrim" aria-hidden="true" />
      <div className="relative z-10 p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 backdrop-blur-md text-[10px] font-bold uppercase tracking-[0.1em] text-white/90">
              <ShieldCheck size={11} /> Tài sản ròng
            </span>
            <div className="text-[clamp(1.75rem,7.8vw,2.2rem)] font-extrabold tracking-[-0.035em] text-white tabular-nums mt-1.5 truncate drop-shadow-sm">
              {formatVnd(netWorth, assetsHidden)}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-white/80 tabular-nums">
            <span>Tài sản {assetPct}%</span>
            <span>Nợ {debtPct}%</span>
          </div>
          <div className="fg-ratio-track">
            <div
              className="fg-ratio-fill"
              style={{ width: `${assetPct}%`, background: 'linear-gradient(90deg, #34d399, #38bdf8)' }}
            />
            <div
              className="fg-ratio-fill"
              style={{ width: `${debtPct}%`, background: 'linear-gradient(90deg, #fb7185, #e11d48)' }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <div className="rounded-2xl px-3 py-2.5 bg-white/12 border border-white/20 backdrop-blur-md min-w-0">
            <span className="text-[10.5px] font-semibold text-white/75 block">Đầu tư (CP/Vàng)</span>
            <div className="text-[14px] font-extrabold tabular-nums text-white truncate mt-0.5">
              {formatVnd(investVal, assetsHidden)}
            </div>
          </div>
          <div className="rounded-2xl px-3 py-2.5 bg-rose-500/20 border border-rose-300/30 backdrop-blur-md min-w-0">
            <span className="text-[10.5px] font-semibold text-rose-100/90 block">Tổng nợ phải trả</span>
            <div className="text-[14px] font-extrabold tabular-nums text-rose-100 truncate mt-0.5">
              {formatVnd(totalDebt, assetsHidden)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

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
 * Illustrated empty state featuring the 3D crystal vault artwork or custom SVG.
 */
export const IllustratedEmptyState: React.FC<{
  imageSrc: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ imageSrc, title, description, action }) => {
  const isRaster = imageSrc.endsWith('.jpg') || imageSrc.endsWith('.png') || imageSrc.endsWith('.webp');
  return (
    <div className="lg-glass rounded-[28px] p-6 text-center flex flex-col items-center gap-3">
      <div className="fg-empty-spotlight">
        <img
          src={imageSrc}
          alt=""
          aria-hidden="true"
          className={
            isRaster
              ? 'w-28 h-28 object-cover rounded-[26px] border border-white/40 shadow-[0_14px_28px_-10px_rgba(11,37,89,0.5)]'
              : 'w-28 h-28 object-contain'
          }
        />
      </div>
      <div className="space-y-1">
        <h3 className="text-[15.5px] font-extrabold text-[var(--fg)]">{title}</h3>
        {description && (
          <p className="text-[12.5px] text-[var(--fg-muted)] max-w-[260px] leading-relaxed mx-auto">
            {description}
          </p>
        )}
      </div>
      {action && <div className="pt-0.5">{action}</div>}
    </div>
  );
};

/**
 * Glowing multi-segment radial donut chart inspired by Fragma-UI BloomStats.
 */
export const BloomStatsChart: React.FC<{
  items: { id: string; label: string; amount: number; pct: number; color: string }[];
  totalExpense: number;
}> = ({ items, totalExpense }) => {
  const size = 156;
  const stroke = 18;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="lg-glass rounded-[26px] p-4 flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="fg-bloom-ring -rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--glass-well)"
            strokeWidth={stroke}
          />
          {items.slice(0, 6).map(it => {
            const frac = totalExpense > 0 ? Math.max(0.015, it.amount / totalExpense) : 0;
            const dash = frac * c;
            const currentOffset = offset;
            offset += dash;
            return (
              <circle
                key={it.id}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={it.color}
                strokeWidth={stroke}
                strokeDasharray={`${Math.max(0, dash - 3)} ${c}`}
                strokeDashoffset={-currentOffset}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--fg-muted)]">Tổng chi</span>
          <span className="text-[16px] font-extrabold text-[var(--fg)] tabular-nums truncate max-w-full mt-0.5">
            {formatCompact(totalExpense)}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {items.slice(0, 4).map(it => (
          <div key={it.id} className="flex items-center justify-between gap-2 text-[12px]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: it.color, boxShadow: `0 0 8px ${it.color}` }} />
              <span className="font-semibold text-[var(--fg)] truncate">{it.label}</span>
            </div>
            <span className="font-extrabold text-[var(--fg)] tabular-nums shrink-0">{it.pct}%</span>
          </div>
        ))}
        {items.length > 4 && (
          <p className="text-[11px] font-medium text-[var(--fg-muted)]">+{items.length - 4} danh mục khác</p>
        )}
      </div>
    </div>
  );
};

const POT_ART = ['/art/pot-vault-scene.jpg', '/art/pot-horizon-scene.jpg'];

/**
 * Scenic 3D editorial card inspired by Fragma-UI SavingsPots.tsx.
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
  const artSrc = POT_ART[index % POT_ART.length];
  const pct = Math.min(100, Math.round((currentAmount / Math.max(1, targetAmount)) * 100));
  const remaining = Math.max(0, targetAmount - currentAmount);
  let monthlyHint = '';
  if (deadline && remaining > 0) {
    const days = Math.max(1, Math.ceil((Date.parse(deadline) - Date.now()) / 86_400_000));
    monthlyHint = `~${formatCompact(Math.ceil(remaining / Math.max(1, days / 30)))}/tháng`;
  }

  return (
    <div className="fg-scenic-pot">
      <div className="fg-scenic-art" style={{ height: 142, background: 'linear-gradient(135deg,#0b1930,#0f4fb8)' }}>
        <img
          src={artSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="fg-scenic-overlay">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/35 backdrop-blur-md border border-white/25 text-white text-[10.5px] font-bold">
                <PiggyBank size={12} />
                <span>Hũ tiết kiệm</span>
              </div>
              <h3 className="text-[18px] font-extrabold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] truncate mt-1">
                {name}
              </h3>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/22 backdrop-blur-md border border-white/40 text-white text-[13.5px] font-extrabold tabular-nums">
              {pct}%
            </span>
          </div>
          {(deadline || monthlyHint) && (
            <p className="text-[11px] font-semibold text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)] tabular-nums">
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
            style={{
              width: `${Math.max(pct > 0 ? 4 : 0, pct)}%`,
              background: color,
              boxShadow: `0 0 12px ${color}88`,
            }}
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
 * Atmospheric deep-glass 30-day cashflow forecast horizon card plotting REAL daily balance curve.
 */
export const ScenicForecastCard: React.FC<{
  minBalance: number;
  alertCount: number;
  points?: number[];
  onOpen: () => void;
}> = ({ minBalance, alertCount, points, onOpen }) => {
  const risky = alertCount > 0 || minBalance < 0;
  const { linePath, areaPath, minDot } = (() => {
    const src = points && points.length >= 2 ? points : risky ? [100, 82, 88, 60, 48, 26, 30, 12] : [35, 42, 38, 52, 60, 58, 72, 84];
    const min = Math.min(...src);
    const max = Math.max(...src);
    const span = Math.max(1, max - min);
    const W = 360;
    const H = 88;
    const padY = 12;
    const coords = src.map((v, i) => {
      const x = (i / (src.length - 1)) * W;
      const y = H - padY - ((v - min) / span) * (H - padY * 2);
      return { x, y, v };
    });
    const lp = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const ap = `${lp} L${W} ${H} L0 ${H} Z`;
    const lowest = coords.reduce((best, cur) => (cur.v < best.v ? cur : best), coords[0]);
    return { linePath: lp, areaPath: ap, minDot: lowest };
  })();

  return (
    <button
      type="button"
      onClick={onOpen}
      className="fg-forecast-art w-full text-left fg-press"
      style={{
        background: risky
          ? 'linear-gradient(125deg, #3b0712 0%, #881337 52%, #e11d48 100%)'
          : 'var(--hero-grad, linear-gradient(125deg, #081730 0%, #1d4ed8 55%, #0ea5e9 100%))',
      }}
    >
      <svg aria-hidden="true" viewBox="0 0 360 88" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
        <defs>
          <linearGradient id="fcArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#fcArea)" />
        <path d={linePath} stroke="rgba(255,255,255,0.82)" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={minDot.x} cy={minDot.y} r="4.5" fill={risky ? '#fda4af' : '#fef08a'} stroke="#ffffff" strokeWidth="1.5" />
      </svg>
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-white/85 inline-flex items-center gap-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
            {risky ? <TrendingDown size={13} /> : <TrendingUp size={13} />}
            <span>Dự báo dòng tiền 30 ngày</span>
          </p>
          <p className="text-[19px] font-extrabold text-white tabular-nums tracking-[-0.02em] mt-0.5 truncate drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]">
            Thấp nhất: {formatVnd(minBalance)}
          </p>
        </div>
        <span className="px-3 py-1.5 rounded-full bg-white/22 backdrop-blur-md border border-white/38 text-[11.5px] font-bold text-white shrink-0">
          {alertCount > 0 ? `${alertCount} cảnh báo` : 'An toàn →'}
        </span>
      </div>
    </button>
  );
};

/**
 * AI Oracle Command Studio Header backed by glowing 3D crystal orb artwork.
 */
export const AiMascotHeader: React.FC<{ providerBadge: string }> = ({ providerBadge }) => (
  <div className="fg-ai-studio">
    <img src="/art/hero-wealth-obsidian.jpg" alt="" aria-hidden="true" className="fg-grand-hero-art opacity-55" />
    <div className="fg-grand-hero-scrim" aria-hidden="true" />
    <div className="relative z-10 fg-ai-orb-wrap fg-mascot-float">
      <img src="/art/ai-oracle-orb.jpg" alt="" aria-hidden="true" className="fg-ai-orb-img" />
    </div>
    <div className="relative z-10 min-w-0 flex-1">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[15.5px] font-extrabold text-white inline-flex items-center gap-1">
          <Sparkles size={14} className="text-amber-300" /> LTMsav AI Studio
        </span>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white">
          {providerBadge}
        </span>
      </div>
      <p className="text-[11.5px] text-white/85 leading-snug mt-0.5">
        Ghi bằng giọng nói, quét hóa đơn/biên lai CK, hoặc hỏi số liệu ví &amp; dự báo 30 ngày.
      </p>
    </div>
  </div>
);

/**
 * Member Passport identity card for ProfileScreen.
 */
export const MemberPassportCard: React.FC<{
  displayName: string;
  versionName: string;
  walletCount: number;
  txCount: number;
  cloudConnected: boolean;
}> = ({ displayName, versionName, walletCount, txCount, cloudConnected }) => (
  <div className="fg-passport-card">
    <img src="/art/hero-wealth-obsidian.jpg" alt="" aria-hidden="true" className="fg-grand-hero-art" />
    <div className="fg-grand-hero-scrim" aria-hidden="true" />
    <div className="relative z-10">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/75">
            LTMsav Member Passport
          </p>
          <h2 className="text-[20px] font-extrabold tracking-[-0.025em] text-white truncate mt-0.5">
            {displayName}
          </h2>
          <p className="text-[11.5px] text-white/80 mt-0.5 tabular-nums">
            v{versionName} · Offline-first · Schema v9
          </p>
        </div>
        <img
          src="/logo.png"
          alt="LTMsav"
          className="w-13 h-13 rounded-2xl border border-white/45 bg-white/15 backdrop-blur-md p-1.5 shrink-0 shadow-lg"
          style={{ width: 52, height: 52 }}
        />
      </div>

      <div className="fg-passport-stats">
        <div className="rounded-2xl bg-white/12 border border-white/20 backdrop-blur-md px-2.5 py-2 text-center">
          <p className="text-[15px] font-extrabold text-white tabular-nums">{walletCount}</p>
          <p className="text-[10px] font-semibold text-white/75">Ví đang dùng</p>
        </div>
        <div className="rounded-2xl bg-white/12 border border-white/20 backdrop-blur-md px-2.5 py-2 text-center">
          <p className="text-[15px] font-extrabold text-white tabular-nums">{txCount}</p>
          <p className="text-[10px] font-semibold text-white/75">Giao dịch</p>
        </div>
        <div className="rounded-2xl bg-white/12 border border-white/20 backdrop-blur-md px-2.5 py-2 text-center">
          <p className="text-[13px] font-extrabold text-white truncate mt-0.5">
            {cloudConnected ? 'Đã kết nối' : 'Cục bộ'}
          </p>
          <p className="text-[10px] font-semibold text-white/75">Cloud Sync</p>
        </div>
      </div>
    </div>
  </div>
);
