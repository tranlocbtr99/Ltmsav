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
    <div className="lg-aurora" aria-hidden="true">
      <span className="lg-aurora-orb lg-aurora-1" />
      <span className="lg-aurora-orb lg-aurora-2" />
      <span className="lg-aurora-orb lg-aurora-3" />
    </div>
    <header className="lg-topbar pt-safe">
      <div className="lg-topbar-inner">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 text-[20px] font-extrabold tracking-[-0.04em] text-[var(--fg)]"
        >
          <img
            src="/logo.png"
            alt=""
            aria-hidden="true"
            className="w-7 h-7 rounded-[9px] border border-white/40 shadow-sm object-cover bg-white/15"
          />
          <span>LTMsav</span>
        </button>

        <div className="flex items-center gap-2">
          {!isOnline && (
            <span className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-semibold">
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
              <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
              <span>{item.label}</span>
              {item.id === 'ledger' && pendingCount > 0 && (
                <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[var(--expense)] text-white text-[9.5px] font-extrabold leading-none flex items-center justify-center tabular-nums shadow-sm">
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
