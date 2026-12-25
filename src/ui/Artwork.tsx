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
 * Antique gold EMV chip + contactless waves (for LustreWallet & MetalBankCard).
 */
export const CardEmvChip: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 60 28"
    className={`h-6 w-auto shrink-0 ${className}`}
    fill="none"
  >
    <rect x="1" y="2" width="32" height="24" rx="5" fill="url(#emvGold)" stroke="rgba(255,248,232,0.72)" strokeWidth="1" />
    <path d="M1 10H12M1 18H12M22 10H33M22 18H33M12 2V26M22 2V26M12 14H22" stroke="rgba(92,62,18,0.48)" strokeWidth="1.1" />
    <path d="M41 9.5C43.2 12 43.2 16 41 18.5" stroke="rgba(242,237,226,0.88)" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M45 6.8C48.6 10.7 48.6 17.3 45 21.2" stroke="rgba(242,237,226,0.66)" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M49 4.5C54 9.7 54 18.3 49 23.5" stroke="rgba(242,237,226,0.44)" strokeWidth="1.7" strokeLinecap="round" />
    <defs>
      <linearGradient id="emvGold" x1="1" y1="2" x2="33" y2="26" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F8E9C2" />
        <stop offset="0.5" stopColor="#D4A853" />
        <stop offset="1" stopColor="#9B7028" />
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
      gradient: 'linear-gradient(135deg, #0d1016 0%, #1c2026 56%, #3a2e1b 100%)',
      label: acc.type === 'credit' ? 'Tín dụng' : 'Ngân hàng',
    };
  }
  if (acc.type === 'cash' || /vietcombank|vcb|vpbank|vpb|ocb/.test(key)) {
    return {
      texture: '/art/card-metal-emerald.jpg',
      gradient: 'linear-gradient(135deg, #0e2420 0%, #1b4d40 58%, #2a6357 100%)',
      label: acc.type === 'cash' ? 'Tiền mặt' : 'Ngân hàng',
    };
  }
  if (acc.type === 'savings') {
    return {
      texture: '/art/card-metal-royal.jpg',
      gradient: 'linear-gradient(135deg, #211b2a 0%, #443154 58%, #684480 100%)',
      label: 'Tiết kiệm',
    };
  }
  if (acc.type === 'wallet' || /momo|zalopay|shopeepay|vnpay|vtpay/.test(key)) {
    return {
      texture: '/art/card-metal-obsidian.jpg',
      gradient: 'linear-gradient(135deg, #321619 0%, #6b2524 58%, #91332c 100%)',
      label: 'Ví ĐT',
    };
  }
  return {
    texture: '/art/card-metal-royal.jpg',
    gradient: 'linear-gradient(135deg, #13222b 0%, #234756 58%, #2f5e6e 100%)',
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
 * Brushed-ink & antique gold bank card for HomeScreen carousel.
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
      className="lg-wallet-card fg-metal-card text-left text-[#f2ede2] fg-press"
      style={{ background: art.gradient }}
    >
      <img src={art.texture} alt="" aria-hidden="true" className="fg-metal-tex opacity-40 mix-blend-luminosity" />
      <div className="fg-metal-foil" aria-hidden="true" />
      <span className="sm-seal-mark absolute right-3 bottom-9 opacity-[0.16] text-[#f2ede2]" aria-hidden="true">財</span>
      <div className="relative z-10 flex items-center justify-between gap-2">
        <CardEmvChip className="h-5" />
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0b0e13]/45 border border-[#d4a853]/35 backdrop-blur-md text-[9.5px] font-bold uppercase tracking-wider text-[#f2ede2]">
          <BankMiniIcon type={account.type} />
          {art.label}
        </span>
      </div>
      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[#f2ede2]/90">
          <span className="truncate">{account.name}</span>
          {last4 && <span className="tabular-nums shrink-0 opacity-85">••{last4}</span>}
        </div>
        <div className="text-[18px] font-extrabold text-[#faf6ed] drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] tabular-nums tracking-tight mt-0.5 truncate">
          {formatVnd(account.balance, assetsHidden)}
        </div>
      </div>
    </button>
  );
};

/**
 * Grand Modern Shuimo editorial hero stage with ink-wash scrim and subtle 財 seal mark.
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
      className="fg-grand-hero-art hidden dark:block opacity-45 mix-blend-luminosity"
    />
    <img
      src="/art/hero-wealth-glacier.jpg"
      alt=""
      aria-hidden="true"
      className="fg-grand-hero-art block dark:hidden opacity-35 mix-blend-luminosity"
    />
    <div className="fg-grand-hero-scrim" aria-hidden="true" />
    <div className="fg-grand-hero-sheen" aria-hidden="true" />
    <span className="sm-seal sm-seal-gold absolute top-3.5 right-3.5 opacity-80 pointer-events-none z-10" aria-hidden="true">財</span>
    <div className="relative z-10">{children}</div>
  </div>
);

/**
 * Net Worth Crown card for AssetsScreen with jade-celadon vs cinnabar ratio bar & 寶 seal.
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
      <img src="/art/hero-wealth-obsidian.jpg" alt="" aria-hidden="true" className="fg-grand-hero-art opacity-40 mix-blend-luminosity" />
      <div className="fg-grand-hero-scrim" aria-hidden="true" />
      <span className="sm-seal absolute top-4 right-4 opacity-85 pointer-events-none z-10" aria-hidden="true">寶</span>
      <div className="relative z-10 p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-2 pr-9">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#f2ede2]/12 border border-[#d4a853]/35 backdrop-blur-md text-[10px] font-bold uppercase tracking-[0.1em] text-[#f2ede2]">
              <ShieldCheck size={11} className="text-[#d4a853]" /> Tài sản ròng
            </span>
            <div className="text-[clamp(1.75rem,7.8vw,2.2rem)] font-extrabold tracking-[-0.035em] text-[#faf6ed] tabular-nums mt-1.5 truncate drop-shadow-sm">
              {formatVnd(netWorth, assetsHidden)}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#f2ede2]/82 tabular-nums">
            <span>Tài sản {assetPct}%</span>
            <span>Nợ {debtPct}%</span>
          </div>
          <div className="fg-ratio-track">
            <div
              className="fg-ratio-fill"
              style={{ width: `${assetPct}%`, background: 'linear-gradient(90deg, #3eb489, #52a392)' }}
            />
            <div
              className="fg-ratio-fill"
              style={{ width: `${debtPct}%`, background: 'linear-gradient(90deg, #e0584f, #be342b)' }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <div className="rounded-2xl px-3 py-2.5 bg-[#f2ede2]/10 border border-[#f2ede2]/18 backdrop-blur-md min-w-0">
            <span className="text-[10.5px] font-semibold text-[#f2ede2]/78 block">Đầu tư (CP/Vàng)</span>
            <div className="text-[14px] font-extrabold tabular-nums text-[#faf6ed] truncate mt-0.5">
              {formatVnd(investVal, assetsHidden)}
            </div>
          </div>
          <div className="rounded-2xl px-3 py-2.5 bg-[#be342b]/24 border border-[#e0584f]/36 backdrop-blur-md min-w-0">
            <span className="text-[10.5px] font-semibold text-[#fce8e6]/90 block">Tổng nợ phải trả</span>
            <div className="text-[14px] font-extrabold tabular-nums text-[#fce8e6] truncate mt-0.5">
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
}> = ({ imageSrc, eyebrow, title, subtitle, accent = 'linear-gradient(135deg, #1b2832, #234756)', right }) => (
  <div className="fg-illus-banner" style={{ background: accent }}>
    <img src={imageSrc} alt="" aria-hidden="true" className="fg-illus-banner-img opacity-40 mix-blend-luminosity" />
    <div className="fg-illus-banner-scrim" />
    <div className="relative z-10 flex items-center justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#e8d5a8]">
            {eyebrow}
          </p>
        )}
        <h2 className="text-[17px] font-extrabold tracking-[-0.02em] text-[#faf6ed] truncate mt-0.5">
          {title}
        </h2>
        {subtitle && (
          <p className="text-[12px] text-[#f2ede2]/88 leading-snug mt-0.5 line-clamp-2">
            {subtitle}
          </p>
        )}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  </div>
);

/**
 * Illustrated empty state featuring warm ink-wash spotlight & refined rice-paper frame.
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
              ? 'w-28 h-28 object-cover rounded-[26px] border border-[var(--gold-hairline)] shadow-[0_14px_28px_-12px_rgba(24,28,34,0.34)]'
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
 * Refined Shuimo radial donut chart with clean xuan-paper / smoked-ink center.
 */
export const BloomStatsChart: React.FC<{
  items: { id: string; label: string; amount: number; pct: number; color: string }[];
  totalExpense: number;
}> = ({ items, totalExpense }) => {
  const size = 156;
  const stroke = 17;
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
          <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--fg-muted)]">Tổng chi</span>
          <span className="text-[16px] font-extrabold text-[var(--fg)] tabular-nums truncate max-w-full mt-0.5">
            {formatCompact(totalExpense)}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {items.slice(0, 4).map(it => (
          <div key={it.id} className="flex items-center justify-between gap-2 text-[12px]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10" style={{ background: it.color }} />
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
 * Scenic ink-wash savings pot card with 福 fortune seal mark.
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
      <div className="fg-scenic-art" style={{ height: 142, background: 'linear-gradient(135deg, #1b2832, #235a6e)' }}>
        <img
          src={artSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        />
        <div className="fg-scenic-overlay">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0b0e13]/45 backdrop-blur-md border border-[#d4a853]/35 text-[#f2ede2] text-[10.5px] font-bold">
                <PiggyBank size={12} className="text-[#d4a853]" />
                <span>Hũ tiết kiệm</span>
              </div>
              <h3 className="text-[18px] font-extrabold text-[#faf6ed] drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] truncate mt-1">
                {name}
              </h3>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="sm-seal" aria-hidden="true">福</span>
              <span className="px-2.5 py-1 rounded-full bg-[#0b0e13]/40 backdrop-blur-md border border-[#f2ede2]/30 text-[#faf6ed] text-[13px] font-extrabold tabular-nums">
                {pct}%
              </span>
            </div>
          </div>
          {(deadline || monthlyHint) && (
            <p className="text-[11px] font-semibold text-[#f2ede2]/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)] tabular-nums">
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
              className="h-8 px-3 rounded-full text-[12px] font-bold text-[#faf6ed] fg-press"
              style={{ background: color }}
            >
              + Góp
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Xóa hũ ${name}`}
              className="w-8 h-8 rounded-full bg-[color-mix(in_srgb,var(--expense)_12%,transparent)] border border-[color-mix(in_srgb,var(--expense)_22%,transparent)] flex items-center justify-center text-[var(--expense)] fg-press"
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
 * Atmospheric ink-wash 30-day cashflow forecast horizon card plotting real daily balance curve.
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
          ? 'linear-gradient(125deg, #2d1112 0%, #6e221e 56%, #a6322a 100%)'
          : 'var(--hero-grad, linear-gradient(125deg, #16222b 0%, #234756 56%, #2f616e 100%))',
      }}
    >
      <svg aria-hidden="true" viewBox="0 0 360 88" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
        <defs>
          <linearGradient id="fcArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d4a853" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#f2ede2" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#fcArea)" />
        <path d={linePath} stroke="rgba(242,237,226,0.82)" strokeWidth="2.1" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={minDot.x} cy={minDot.y} r="4.5" fill={risky ? '#f2a29b' : '#e6c273'} stroke="#faf6ed" strokeWidth="1.5" />
      </svg>
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-[#e8d5a8] inline-flex items-center gap-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
            {risky ? <TrendingDown size={13} /> : <TrendingUp size={13} />}
            <span>Dự báo dòng tiền 30 ngày</span>
          </p>
          <p className="text-[16px] font-extrabold text-[#faf6ed] tabular-nums tracking-[-0.02em] mt-0.5 truncate drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]">
            {formatVnd(minBalance)}
          </p>
        </div>
        <span className="px-3 py-1.5 rounded-full bg-[#0b0e13]/40 backdrop-blur-md border border-[#d4a853]/38 text-[11.5px] font-bold text-[#f2ede2] shrink-0">
          {alertCount > 0 ? `${alertCount} cảnh báo` : 'An toàn →'}
        </span>
      </div>
    </button>
  );
};

/**
 * AI Oracle Studio Header with ink-wash backdrop, antique gold ring & 智 wisdom seal.
 */
export const AiMascotHeader: React.FC<{ providerBadge: string }> = ({ providerBadge }) => (
  <div className="fg-ai-studio">
    <img src="/art/hero-wealth-obsidian.jpg" alt="" aria-hidden="true" className="fg-grand-hero-art opacity-38 mix-blend-luminosity" />
    <div className="fg-grand-hero-scrim" aria-hidden="true" />
    <span className="sm-seal sm-seal-gold absolute top-3 right-3 opacity-85 pointer-events-none z-10" aria-hidden="true">智</span>
    <div className="relative z-10 fg-ai-orb-wrap fg-mascot-float">
      <img src="/art/ai-oracle-orb.jpg" alt="" aria-hidden="true" className="fg-ai-orb-img" />
    </div>
    <div className="relative z-10 min-w-0 flex-1 pr-7">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[15.5px] font-extrabold text-[#faf6ed] inline-flex items-center gap-1">
          <Sparkles size={14} className="text-[#d4a853]" /> LTMsav AI Studio
        </span>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#0b0e13]/42 backdrop-blur-md border border-[#d4a853]/35 text-[#f2ede2]">
          {providerBadge}
        </span>
      </div>
      <p className="text-[11.5px] text-[#f2ede2]/88 leading-snug mt-0.5">
        Ghi bằng giọng nói, quét hóa đơn/biên lai CK, hoặc hỏi số liệu ví &amp; dự báo 30 ngày.
      </p>
    </div>
  </div>
);

/**
 * Member Passport identity card for ProfileScreen with antique gold accents & 寶 seal.
 */
export const MemberPassportCard: React.FC<{
  displayName: string;
  versionName: string;
  walletCount: number;
  txCount: number;
  cloudConnected: boolean;
}> = ({ displayName, versionName, walletCount, txCount, cloudConnected }) => (
  <div className="fg-passport-card">
    <img src="/art/hero-wealth-obsidian.jpg" alt="" aria-hidden="true" className="fg-grand-hero-art opacity-40 mix-blend-luminosity" />
    <div className="fg-grand-hero-scrim" aria-hidden="true" />
    <span className="sm-seal-mark absolute right-4 bottom-16 opacity-[0.14] text-[#d4a853]" aria-hidden="true">寶</span>
    <div className="relative z-10">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#e8d5a8]">
            LTMsav Member Passport
          </p>
          <h2 className="text-[20px] font-extrabold tracking-[-0.025em] text-[#faf6ed] truncate mt-0.5">
            {displayName}
          </h2>
          <p className="text-[11.5px] text-[#f2ede2]/82 mt-0.5 tabular-nums">
            v{versionName} · Offline-first · Schema v9
          </p>
        </div>
        <img
          src="/logo.png"
          alt="LTMsav"
          className="rounded-2xl border border-[#d4a853]/45 bg-[#f2ede2]/10 backdrop-blur-md p-1.5 shrink-0 shadow-lg"
          style={{ width: 52, height: 52 }}
        />
      </div>

      <div className="fg-passport-stats">
        <div className="rounded-2xl bg-[#f2ede2]/10 border border-[#f2ede2]/18 backdrop-blur-md px-2.5 py-2 text-center">
          <p className="text-[15px] font-extrabold text-[#faf6ed] tabular-nums">{walletCount}</p>
          <p className="text-[10px] font-semibold text-[#f2ede2]/78">Ví đang dùng</p>
        </div>
        <div className="rounded-2xl bg-[#f2ede2]/10 border border-[#f2ede2]/18 backdrop-blur-md px-2.5 py-2 text-center">
          <p className="text-[15px] font-extrabold text-[#faf6ed] tabular-nums">{txCount}</p>
          <p className="text-[10px] font-semibold text-[#f2ede2]/78">Giao dịch</p>
        </div>
        <div className="rounded-2xl bg-[#f2ede2]/10 border border-[#f2ede2]/18 backdrop-blur-md px-2.5 py-2 text-center">
          <p className="text-[13px] font-extrabold text-[#faf6ed] truncate mt-0.5">
            {cloudConnected ? 'Đã kết nối' : 'Cục bộ'}
          </p>
          <p className="text-[10px] font-semibold text-[#f2ede2]/78">Cloud Sync</p>
        </div>
      </div>
    </div>
  </div>
);
