import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Cookie,
  Flame,
  Heart,
  Settings,
  Sparkles,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';
import { Account, SavingsGoal, SavingsPetSpecies, SavingsPetState } from '../types';
import {
  PET_STAGES,
  computePetStatus,
  computeTotalSavingsForPet,
} from '../services/petEngine';
import { SavingsPetAvatar } from './SavingsPetAvatar';
import { GlassButton, Sheet, formatCompact, formatVnd } from '../ui/glass';

interface SavingsPetHabitatProps {
  pet: SavingsPetState;
  accounts: Account[];
  savingsGoals: SavingsGoal[];
  onFeed: (amount: number, goalId?: string) => void;
  onTapPet: () => void;
  onSavePetConfig: (next: SavingsPetState) => void;
  onToast: (msg: string) => void;
}

const FEED_PRESETS = [10_000, 20_000, 50_000, 100_000];

export const SavingsPetHabitat: React.FC<SavingsPetHabitatProps> = ({
  pet,
  accounts,
  savingsGoals,
  onFeed,
  onTapPet,
  onSavePetConfig,
  onToast,
}) => {
  const [bouncing, setBouncing] = useState(false);
  const [hearts, setHearts] = useState<number[]>([]);
  const [customBubble, setCustomBubble] = useState<string | null>(null);
  const [feedSheet, setFeedSheet] = useState(false);
  const [feedAmtStr, setFeedAmtStr] = useState(String(pet.dailyMinFeedVnd || 20_000));
  const [feedGoalId, setFeedGoalId] = useState(savingsGoals[0]?.id || '');
  const [configSheet, setConfigSheet] = useState(false);

  const [editName, setEditName] = useState(pet.name);
  const [editSpecies, setEditSpecies] = useState<SavingsPetSpecies>(pet.species);
  const [editMinStr, setEditMinStr] = useState(String(pet.dailyMinFeedVnd));
  const [editRemind, setEditRemind] = useState(pet.reminderEnabled);
  const [editTime, setEditTime] = useState(pet.reminderTime || '20:30');

  const totalSavings = useMemo(
    () => computeTotalSavingsForPet(accounts, savingsGoals, pet),
    [accounts, savingsGoals, pet]
  );
  const status = useMemo(() => computePetStatus(pet, totalSavings), [pet, totalSavings]);

  const handlePetClick = () => {
    setBouncing(true);
    const id = Date.now() + Math.random();
    setHearts(prev => [...prev.slice(-4), id]);
    const lines = [
      `Hi hi nhột quá! ${pet.name} thương bạn lắm 💕`,
      `Tiết kiệm thêm chút là ${pet.name} cao lên nữa đó!`,
      `Chạm cái là có năng lượng ngay ✨`,
    ];
    setCustomBubble(lines[Math.floor(Math.random() * lines.length)]);
    onTapPet();
    window.setTimeout(() => setBouncing(false), 520);
    window.setTimeout(() => setHearts(prev => prev.filter(x => x !== id)), 1100);
    window.setTimeout(() => setCustomBubble(null), 2600);
  };

  const quickFeed = (amount: number) => {
    onFeed(amount, savingsGoals[0]?.id);
    setBouncing(true);
    const id = Date.now();
    setHearts(prev => [...prev.slice(-4), id]);
    setCustomBubble(`Ngon quá! +${formatCompact(amount)} tiết kiệm 🍪✨`);
    window.setTimeout(() => setBouncing(false), 560);
    window.setTimeout(() => setHearts(prev => prev.filter(x => x !== id)), 1200);
    window.setTimeout(() => setCustomBubble(null), 2800);
  };

  const openConfig = () => {
    setEditName(pet.name);
    setEditSpecies(pet.species);
    setEditMinStr(String(pet.dailyMinFeedVnd));
    setEditRemind(pet.reminderEnabled);
    setEditTime(pet.reminderTime || '20:30');
    setConfigSheet(true);
  };

  const saveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const minVal = Math.max(1_000, Number(editMinStr.replace(/[^\d]/g, '')) || 20_000);
    onSavePetConfig({
      ...pet,
      name: editName.trim() || 'Mochi',
      species: editSpecies,
      dailyMinFeedVnd: minVal,
      reminderEnabled: editRemind,
      reminderTime: editTime || '20:30',
    });
    setConfigSheet(false);
    onToast(`Đã lưu cài đặt cho ${editName.trim() || 'Mochi'}!`);
  };

  const submitCustomFeed = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(feedAmtStr.replace(/[^\d]/g, '')) || 0;
    if (amt <= 0) {
      onToast('Nhập số tiền tiết kiệm hợp lệ.');
      return;
    }
    onFeed(amt, feedGoalId || savingsGoals[0]?.id);
    setFeedSheet(false);
    setBouncing(true);
    setCustomBubble(`Măm măm +${formatCompact(amt)} nha! 🥰`);
    window.setTimeout(() => setBouncing(false), 560);
    window.setTimeout(() => setCustomBubble(null), 2800);
  };

  const isFox = pet.species === 'mochi-fox';
  const stageBg = isFox
    ? 'linear-gradient(160deg, #fff1e6 0%, #ffe4ec 52%, #e0e7ff 100%)'
    : 'linear-gradient(160deg, #e0f2fe 0%, #ede9fe 55%, #dcfce7 100%)';
  const stageBgDark = isFox
    ? 'linear-gradient(160deg, #2a1721 0%, #1c1933 56%, #0f172a 100%)'
    : 'linear-gradient(160deg, #0c1f35 0%, #1b1738 56%, #082320 100%)';

  const hungryAlert = status.mood === 'hungry' || status.mood === 'starving';
  const minBtn = pet.dailyMinFeedVnd;
  const quickAmounts = Array.from(new Set([minBtn, minBtn * 2, 100_000])).slice(0, 3);

  return (
    <div className="fg-pet-card">
      {/* Cute Sanctuary Habitat */}
      <div
        className="fg-pet-stage"
        style={{ background: stageBg }}
        data-dark-bg={stageBgDark}
      >
        {/* Top badges */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-2.5 py-1 rounded-full bg-white/75 dark:bg-black/35 backdrop-blur-md text-[11px] font-extrabold text-slate-800 dark:text-white shadow-sm">
              Lv.{status.level} · {status.stage.title}
            </span>
            {pet.streakDays > 0 && (
              <span className="px-2 py-1 rounded-full bg-orange-500/90 text-white text-[10.5px] font-extrabold inline-flex items-center gap-0.5 shadow-sm tabular-nums">
                <Flame size={11} /> {pet.streakDays} ngày
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={openConfig}
            aria-label="Cài đặt linh thú"
            className="w-8 h-8 rounded-full bg-white/75 dark:bg-black/35 backdrop-blur-md flex items-center justify-center text-slate-700 dark:text-white fg-press shadow-sm"
          >
            <Settings size={15} />
          </button>
        </div>

        {/* Speech Bubble */}
        <div className="relative z-10 flex justify-center mt-2">
          <div className="fg-pet-bubble">
            {customBubble || status.speech}
          </div>
        </div>

        {/* Interactive Animated Pet */}
        <div className="relative z-10 flex justify-center items-center py-1">
          <button
            type="button"
            onClick={handlePetClick}
            aria-label={`Vuốt ve linh thú ${pet.name}`}
            className="relative focus:outline-none fg-press cursor-pointer"
          >
            <SavingsPetAvatar
              species={pet.species}
              stage={status.stage.id}
              mood={status.mood}
              size={164}
              bouncing={bouncing}
            />
            {hearts.map((id, i) => (
              <span
                key={id}
                className="fg-pet-heart"
                style={{ left: `${38 + (i % 3) * 14}%` }}
                aria-hidden="true"
              >
                <Heart size={18} className="fill-rose-500 text-rose-500" />
              </span>
            ))}
          </button>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-2 text-[11.5px] font-bold">
          <span className="text-slate-800 dark:text-white/95 truncate">
            {pet.name} · <span className="opacity-75 font-semibold">Chạm để vuốt ve</span>
          </span>
          <span
            className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold shrink-0"
            style={{
              background:
                status.mood === 'starving'
                  ? 'rgba(225,29,72,0.18)'
                  : status.mood === 'hungry'
                    ? 'rgba(217,119,6,0.2)'
                    : 'rgba(5,150,105,0.18)',
              color:
                status.mood === 'starving'
                  ? '#be123c'
                  : status.mood === 'hungry'
                    ? '#b45309'
                    : '#047857',
            }}
          >
            {status.moodLabel}
          </span>
        </div>
      </div>

      {/* Stats + Quick Feed Controls */}
      <div className="p-3.5 space-y-3 bg-[var(--glass-surface-strong)]">
        {/* Fullness & Evolution bars */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-[var(--fg-muted)] inline-flex items-center gap-1">
                {hungryAlert ? (
                  <AlertTriangle size={11} style={{ color: status.mood === 'starving' ? 'var(--expense)' : 'var(--warning)' }} />
                ) : (
                  <Cookie size={11} style={{ color: 'var(--income)' }} />
                )}
                Độ no hôm nay
              </span>
              <span className="tabular-nums text-[var(--fg)]">{status.fullness}%</span>
            </div>
            <div className="fg-pot-bar" style={{ height: 7 }}>
              <div
                className="fg-pot-fill"
                style={{
                  width: `${status.fullness}%`,
                  background:
                    status.mood === 'starving'
                      ? 'var(--expense)'
                      : status.mood === 'hungry'
                        ? 'var(--warning)'
                        : 'var(--income)',
                }}
              />
            </div>
            <p className="text-[10.5px] text-[var(--fg-muted)] tabular-nums truncate">
              {formatCompact(status.todayFedVnd)} / {formatCompact(status.dailyMinFeedVnd)}
            </p>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-[var(--fg-muted)] inline-flex items-center gap-1">
                <Sparkles size={11} style={{ color: 'var(--accent)' }} /> Tiến hóa
              </span>
              <span className="tabular-nums text-[var(--fg)]">{status.progressPct}%</span>
            </div>
            <div className="fg-pot-bar" style={{ height: 7 }}>
              <div
                className="fg-pot-fill"
                style={{
                  width: `${Math.max(4, status.progressPct)}%`,
                  background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                }}
              />
            </div>
            <p className="text-[10.5px] text-[var(--fg-muted)] tabular-nums truncate">
              {status.nextStage
                ? `Còn ${formatCompact(status.toNextStageVnd)} → ${status.nextStage.title}`
                : 'Đã đạt cấp tối đa!'}
            </p>
          </div>
        </div>

        {/* Feed Buttons */}
        <div className="flex flex-wrap gap-1.5">
          {quickAmounts.map(amt => (
            <button
              key={amt}
              type="button"
              onClick={() => quickFeed(amt)}
              className="flex-1 min-w-[78px] h-9 px-2.5 rounded-full text-[12px] font-extrabold text-white fg-press inline-flex items-center justify-center gap-1"
              style={{
                background:
                  amt === minBtn
                    ? 'linear-gradient(135deg, #f97316, #ec4899)'
                    : 'linear-gradient(135deg, var(--accent), var(--accent-2))',
              }}
            >
              <Cookie size={13} /> +{formatCompact(amt)}
            </button>
          ))}
          <GlassButton
            size="sm"
            onClick={() => {
              setFeedAmtStr(String(pet.dailyMinFeedVnd));
              setFeedGoalId(savingsGoals[0]?.id || '');
              setFeedSheet(true);
            }}
          >
            Tùy chọn
          </GlassButton>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)] pt-0.5">
          <span className="inline-flex items-center gap-1">
            <BellRing size={11} style={{ color: 'var(--accent)' }} />
            {pet.reminderEnabled
              ? `Nhắc cho ăn lúc ${pet.reminderTime} (tối thiểu ${formatCompact(pet.dailyMinFeedVnd)}/ngày)`
              : 'Đang tắt nhắc cho ăn hàng ngày'}
          </span>
          <span className="tabular-nums font-bold text-[var(--fg)]">
            Tổng: {formatCompact(status.totalSavingsVnd)}
          </span>
        </div>
      </div>

      {/* Custom Feed Sheet */}
      <Sheet open={feedSheet} title={`Cho ${pet.name} ăn tiết kiệm`} onClose={() => setFeedSheet(false)}>
        <form onSubmit={submitCustomFeed} className="space-y-3">
          <p className="text-[12.5px] text-[var(--fg-muted)] leading-relaxed">
            Số tiền cho ăn sẽ được <strong>cộng thẳng vào Hũ tiết kiệm</strong> của bạn. Càng tiết kiệm nhiều, linh thú càng mau tiến hóa!
          </p>
          <input
            inputMode="numeric"
            value={feedAmtStr}
            onChange={e => setFeedAmtStr(e.target.value.replace(/[^\d]/g, ''))}
            placeholder="Số tiền nạp tiết kiệm (VND)"
            className="lg-input font-bold tabular-nums"
          />
          {savingsGoals.length > 0 && (
            <select
              value={feedGoalId}
              onChange={e => setFeedGoalId(e.target.value)}
              className="lg-input"
            >
              {savingsGoals.map(g => (
                <option key={g.id} value={g.id}>
                  Góp vào hũ: {g.name} ({formatCompact(g.currentAmount)})
                </option>
              ))}
            </select>
          )}
          <GlassButton type="submit" variant="primary" className="w-full">
            <Cookie size={15} /> Xác nhận cho {pet.name} ăn
          </GlassButton>
        </form>
      </Sheet>

      {/* Pet Config Sheet */}
      <Sheet open={configSheet} title="Cài đặt Linh thú tiết kiệm" onClose={() => setConfigSheet(false)}>
        <form onSubmit={saveConfig} className="space-y-3">
          <label className="block space-y-1 text-[12px] font-semibold text-[var(--fg-muted)]">
            <span>Tên linh thú</span>
            <input
              value={editName}
              onChange={e => setEditName(e.target.value)}
              maxLength={24}
              placeholder="VD: Mochi, Bé Mây..."
              className="lg-input"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-[12px] font-semibold text-[var(--fg-muted)] block">Loài linh thú</span>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['mochi-fox', 'Mochi Hồ Ly', 'Cam kem đào'],
                ['cloud-dragon', 'Rồng Mây', 'Xanh trời tím'],
              ] as const).map(([id, title, sub]) => {
                const active = editSpecies === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setEditSpecies(id)}
                    className="p-2.5 rounded-2xl border text-center transition fg-press"
                    style={{
                      background: active ? 'rgba(0,122,255,0.12)' : 'var(--glass-well)',
                      borderColor: active ? 'var(--accent)' : 'var(--glass-border-outer)',
                    }}
                  >
                    <div className="flex justify-center">
                      <SavingsPetAvatar species={id} stage="teen" mood="happy" size={56} />
                    </div>
                    <p className="text-[12.5px] font-extrabold text-[var(--fg)] mt-1">{title}</p>
                    <p className="text-[10.5px] text-[var(--fg-muted)]">{sub}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[12px] font-semibold text-[var(--fg-muted)] block">
              Mức cho ăn tối thiểu mỗi ngày (VND)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {FEED_PRESETS.map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setEditMinStr(String(p))}
                  className="px-3 h-8 rounded-full text-[11.5px] font-bold border transition"
                  style={{
                    background: Number(editMinStr) === p ? 'var(--accent)' : 'var(--glass-well)',
                    color: Number(editMinStr) === p ? '#fff' : 'var(--fg)',
                    borderColor: Number(editMinStr) === p ? 'var(--accent)' : 'var(--glass-border-outer)',
                  }}
                >
                  {formatCompact(p)}
                </button>
              ))}
            </div>
            <input
              aria-label="Mức cho ăn tối thiểu mỗi ngày"
              inputMode="numeric"
              value={editMinStr}
              onChange={e => setEditMinStr(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="Số tiền tối thiểu / ngày"
              className="lg-input tabular-nums font-bold"
            />
          </div>

          <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)]">
            <label className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[var(--fg)]">
              <input
                type="checkbox"
                checked={editRemind}
                onChange={e => setEditRemind(e.target.checked)}
              />
              Nhắc cho ăn mỗi ngày
            </label>
            <input
              type="time"
              value={editTime}
              onChange={e => setEditTime(e.target.value)}
              className="lg-input text-[12px]"
              style={{ width: 106, height: 34, paddingTop: 0, paddingBottom: 0 }}
            />
          </div>

          <div className="rounded-2xl p-2.5 bg-[var(--glass-well)] border border-[var(--glass-border-outer)] space-y-1">
            <p className="text-[11px] font-bold text-[var(--fg-muted)]">Mốc tiến hóa theo tổng tiết kiệm</p>
            <div className="grid grid-cols-1 gap-0.5 text-[11px] text-[var(--fg)] tabular-nums">
              {PET_STAGES.map(st => (
                <div key={st.id} className="flex justify-between">
                  <span>Lv.{st.level} · {st.title}</span>
                  <span className="font-bold text-[var(--fg-muted)]">{formatVnd(st.minSavingsVnd)}</span>
                </div>
              ))}
            </div>
          </div>

          <GlassButton type="submit" variant="primary" className="w-full">
            Lưu cài đặt linh thú
          </GlassButton>
        </form>
      </Sheet>
    </div>
  );
};

/**
 * Compact companion card for HomeScreen showing live pet mood & 1-tap open/feed.
 */
export const SavingsPetMiniCard: React.FC<{
  pet: SavingsPetState;
  accounts: Account[];
  savingsGoals: SavingsGoal[];
  onOpenHabitat: () => void;
  onQuickFeed: (amount: number) => void;
}> = ({ pet, accounts, savingsGoals, onOpenHabitat, onQuickFeed }) => {
  const totalSavings = useMemo(
    () => computeTotalSavingsForPet(accounts, savingsGoals, pet),
    [accounts, savingsGoals, pet]
  );
  const status = useMemo(() => computePetStatus(pet, totalSavings), [pet, totalSavings]);
  const hungry = status.mood === 'hungry' || status.mood === 'starving';

  return (
    <div className="lg-glass rounded-[24px] p-3 flex items-center gap-2.5">
      <button
        type="button"
        onClick={onOpenHabitat}
        aria-label={`Mở khu nuôi linh thú ${pet.name}`}
        className="shrink-0 fg-press"
      >
        <SavingsPetAvatar
          species={pet.species}
          stage={status.stage.id}
          mood={status.mood}
          size={62}
        />
      </button>

      <button type="button" onClick={onOpenHabitat} className="min-w-0 flex-1 text-left">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[13.5px] font-extrabold text-[var(--fg)] truncate">
            {pet.name}
          </span>
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--glass-well)] text-[var(--fg-muted)]">
            Lv.{status.level}
          </span>
          {pet.streakDays > 0 && (
            <span className="text-[10px] font-bold text-orange-500 inline-flex items-center gap-0.5 tabular-nums">
              <Flame size={10} /> {pet.streakDays}
            </span>
          )}
        </div>
        <p
          className="text-[11.5px] font-semibold truncate mt-0.5"
          style={{
            color:
              status.mood === 'starving'
                ? 'var(--expense)'
                : status.mood === 'hungry'
                  ? 'var(--warning)'
                  : 'var(--income)',
          }}
        >
          {hungry
            ? `Đang đói · Cần +${formatCompact(status.remainingTodayVnd)}`
            : `${status.moodLabel}`}
        </p>
        <div className="fg-pot-bar mt-1.5" style={{ height: 5 }}>
          <div
            className="fg-pot-fill"
            style={{
              width: `${Math.max(6, status.fullness)}%`,
              background:
                status.mood === 'starving'
                  ? 'var(--expense)'
                  : status.mood === 'hungry'
                    ? 'var(--warning)'
                    : 'var(--income)',
            }}
          />
        </div>
      </button>

      {hungry ? (
        <button
          type="button"
          onClick={() => onQuickFeed(status.remainingTodayVnd || pet.dailyMinFeedVnd)}
          className="h-9 px-3 rounded-full text-[11.5px] font-extrabold text-white shrink-0 fg-press inline-flex items-center gap-1"
          style={{ background: 'linear-gradient(135deg, #f97316, #ec4899)' }}
        >
          <Cookie size={13} /> Cho ăn
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenHabitat}
          aria-label="Xem linh thú"
          className="w-8 h-8 rounded-full bg-[var(--glass-well)] flex items-center justify-center text-[var(--fg-muted)] shrink-0 fg-press"
        >
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
};
