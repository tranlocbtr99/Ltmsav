import React, { useEffect, useRef, useState } from 'react';
import {
  House,
  ReceiptText,
  Sparkles,
  Wallet,
  CalendarDays,
  Sun,
  Moon,
  Lock,
  UserRound,
  WifiOff,
} from 'lucide-react';

export type ScreenId = 'home' | 'ledger' | 'ai' | 'assets' | 'plan' | 'profile';

/**
 * Shared Modern Chinese Ink-Wash ("Thủy Mặc Hiện Đại") mountain & mist backdrop.
 * Pure SVG + CSS transforms (pointer-events: none, GPU-safe, adapts to Light/Dark & 4 Shuimo themes).
 */
const ShuimoBackdrop: React.FC = () => (
  <div className="lg-aurora sm-backdrop" aria-hidden="true">
    <span className="sm-paper-grain" />
    <span className="sm-moon-wash" />
    <span className="sm-mist sm-mist-1" />
    <span className="sm-mist sm-mist-2" />
    <svg
      className="sm-mountain-svg"
      viewBox="0 0 1200 420"
      preserveAspectRatio="xMidYMax slice"
      fill="none"
    >
      {/* Distant pale ink peaks */}
      <path
        className="sm-mtn-far"
        d="M-40 420V255C65 215 142 150 232 162C312 172 368 238 446 210C538 176 616 96 718 118C812 138 874 226 964 202C1054 178 1126 118 1240 156V420H-40Z"
      />
      {/* Mid-ground misty ridge */}
      <path
        className="sm-mtn-mid"
        d="M-40 420V304C92 268 186 212 288 238C392 264 468 320 584 274C688 232 768 164 882 198C988 230 1072 286 1240 242V420H-40Z"
      />
      {/* Low ink wash foothills */}
      <path
        className="sm-mtn-near"
        d="M-40 420V350C120 318 242 292 384 328C516 362 632 374 776 336C912 300 1044 294 1240 342V420H-40Z"
      />
    </svg>
    <span className="sm-mist sm-mist-3" />
    <span className="sm-backdrop-vignette" />
  </div>
);

export const TopBar: React.FC<{
  current: ScreenId;
  isDark: boolean;
  isOnline: boolean;
  securityEnabled: boolean;
  onNavigate: (id: ScreenId) => void;
  onToggleTheme: () => void;
  onLock?: () => void;
}> = ({ current, isDark, isOnline, securityEnabled, onNavigate, onToggleTheme, onLock }) => (
  <>
    <ShuimoBackdrop />
    <header className="lg-topbar pt-safe">
      <div className="lg-topbar-inner">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2.5 text-[19px] font-extrabold tracking-[-0.03em] text-[var(--fg)]"
        >
          <span className="relative inline-flex shrink-0">
            <img
              src="/logo.png"
              alt=""
              aria-hidden="true"
              className="w-7 h-7 rounded-[9px] border border-[var(--glass-border-outer)] shadow-sm object-cover bg-[var(--glass-surface-strong)]"
            />
            <span className="sm-brand-seal-dot" aria-hidden="true" />
          </span>
          <span>LTMsav</span>
        </button>

        <div className="flex items-center gap-2">
          {!isOnline && (
            <span className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] border border-[color-mix(in_srgb,var(--warning)_28%,transparent)] text-[var(--warning)] text-[11px] font-semibold">
              <WifiOff size={13} /> Offline
            </span>
          )}
          <div className="lg-group" role="group" aria-label="Điều khiển nhanh">
            <button
              type="button"
              className="lg-group-btn"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            {securityEnabled && onLock && (
              <button
                type="button"
                className="lg-group-btn"
                onClick={onLock}
                aria-label="Khóa ứng dụng"
              >
                <Lock size={16} />
              </button>
            )}
            <button
              type="button"
              className="lg-group-btn"
              aria-current={current === 'profile' ? 'page' : undefined}
              onClick={() => onNavigate('profile')}
              aria-label="Hồ sơ và Cài đặt"
            >
              <UserRound size={17} />
            </button>
          </div>
        </div>
      </div>
    </header>
  </>
);

const DOCK_ITEMS: { id: Exclude<ScreenId, 'profile'>; label: string; icon: typeof House }[] = [
  { id: 'home', label: 'Trang chủ', icon: House },
  { id: 'ledger', label: 'Sổ cái', icon: ReceiptText },
  { id: 'ai', label: 'AI', icon: Sparkles },
  { id: 'assets', label: 'Tài sản', icon: Wallet },
  { id: 'plan', label: 'Kế hoạch', icon: CalendarDays },
];

export const FloatingDock: React.FC<{
  current: ScreenId;
  pendingCount?: number;
  onSelect: (id: ScreenId) => void;
}> = ({ current, pendingCount = 0, onSelect }) => {
  const activeIndex = DOCK_ITEMS.findIndex(item => item.id === current);
  const prevIndexRef = useRef(activeIndex);
  const [traveling, setTraveling] = useState(false);

  useEffect(() => {
    if (activeIndex >= 0 && prevIndexRef.current !== activeIndex) {
      prevIndexRef.current = activeIndex;
      setTraveling(true);
      const timer = setTimeout(() => setTraveling(false), 400);
      return () => clearTimeout(timer);
    }
    if (activeIndex >= 0) {
      prevIndexRef.current = activeIndex;
    }
  }, [activeIndex]);

  return (
    <div className="lg-dock-wrap">
      <nav className="lg-dock" aria-label="Điều hướng chính">
        <span
          aria-hidden="true"
          className="lg-dock-lens"
          data-hidden={activeIndex < 0 || undefined}
          style={{
            width: `calc((100% - 8px) / ${DOCK_ITEMS.length})`,
            transform: `translateX(${Math.max(0, activeIndex) * 100}%)`,
          }}
        >
          <span className="lg-dock-lens-body" data-traveling={traveling || undefined} />
        </span>
        {DOCK_ITEMS.map(item => {
          const Icon = item.icon;
          const active = current === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className="lg-dock-tab relative"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelect(item.id)}
            >
              <Icon size={19} strokeWidth={active ? 2.2 : 1.75} />
              <span>{item.label}</span>
              {item.id === 'ledger' && pendingCount > 0 && (
                <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[var(--seal)] text-[var(--seal-fg)] text-[9.5px] font-extrabold leading-none flex items-center justify-center tabular-nums shadow-sm border border-[var(--glass-rim)]">
                  {pendingCount > 9 ? '9+' : pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
