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

const ShuimoBackdrop: React.FC<{ isFox: boolean }> = ({ isFox }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 380 280"
    preserveAspectRatio="xMidYMid slice"
    className="absolute inset-0 w-full h-full pointer-events-none"
  >
    {/* Pale golden sun/moon disk */}
    <circle cx="88" cy="72" r="34" fill={isFox ? '#fde6ba' : '#dbeafe'} opacity="0.55" />
    <circle cx="88" cy="72" r="24" fill="#fffaf0" opacity="0.72" />

    {/* Distant misty ink-wash mountains (3 planes) */}
    <path
      d="M0 198 L58 142 L112 174 L178 118 L244 166 L306 128 L380 176 L380 280 L0 280 Z"
      fill={isFox ? '#8c7e74' : '#537b80'}
      opacity="0.16"
    />
    <path
      d="M0 222 L76 168 L142 198 L224 152 L292 192 L380 162 L380 280 L0 280 Z"
      fill={isFox ? '#524b47' : '#2d535c'}
      opacity="0.22"
    />
    <path
      d="M0 248 L96 208 L188 238 L280 202 L380 232 L380 280 L0 280 Z"
      fill={isFox ? '#2c2927' : '#18333a'}
      opacity="0.2"
    />

    {/* Delicate drifting auspicious cloud */}
    <path
      d="M22 118 C32 108 50 110 56 120 C68 118 76 126 70 132 L22 132 Z"
      fill="#ffffff"
      opacity="0.45"
      className="fg-pet-cloud"
    />

    {/* Framing Vermilion Plum Blossom Branch (top-right) */}
    <g opacity="0.88">
      <path
        d="M384 18 C346 32 318 46 286 78 M332 38 C324 58 310 68 296 72 M352 28 C356 48 348 64 334 74"
        fill="none"
        stroke="#3b2f2f"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {[
        [342, 34, 6], [318, 52, 7], [298, 66, 5.5], [286, 78, 5],
        [334, 74, 5.5], [358, 48, 5], [364, 24, 6.5],
      ].map(([x, y, r], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle cx="0" cy="0" r={r} fill={isFox ? '#dc4c42' : '#f48fb1'} opacity="0.85" />
          <circle cx="0" cy="0" r={r * 0.35} fill="#fef08a" />
        </g>
      ))}
    </g>
  </svg>
);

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
      `Linh khí dâng tràn! ${pet.name} cảm ơn chủ nhân 💕`,
      `Tích tiểu thành đại, ${pet.name} sắp hóa thần rồi!`,
      `Chạm nhẹ một cái, tài lộc vượng cả ngày ✨`,
    ];
    setCustomBubble(lines[Math.floor(Math.random() * lines.length)]);
    onTapPet();
    window.setTimeout(() => setBouncing(false), 540);
    window.setTimeout(() => setHearts(prev => prev.filter(x => x !== id)), 1150);
    window.setTimeout(() => setCustomBubble(null), 2700);
  };

  const quickFeed = (amount: number) => {
    onFeed(amount, savingsGoals[0]?.id);
    setBouncing(true);
    const id = Date.now();
    setHearts(prev => [...prev.slice(-4), id]);
    setCustomBubble(`Đa tạ chủ nhân! +${formatCompact(amount)} linh khí tiết kiệm ✨`);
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
    setCustomBubble(`Măm măm +${formatCompact(amt)} linh khí! 🥰`);
    window.setTimeout(() => setBouncing(false), 560);
    window.setTimeout(() => setCustomBubble(null), 2800);
  };

  const isFox = pet.species === 'mochi-fox';
  const hungryAlert = status.mood === 'hungry' || status.mood === 'starving';
  const minBtn = pet.dailyMinFeedVnd;
  const quickAmounts = Array.from(new Set([minBtn, minBtn * 2, 100_000])).slice(0, 3);

  return (
    <div className="fg-pet-card">
      {/* Chinese 3D Ink-Wash Mountain Sanctuary (Sơn Thủy Thủy Mặc) */}
      <div className="fg-shuimo-stage">
        <ShuimoBackdrop isFox={isFox} />

        {/* Traditional Vermilion Cinnabar Seal Stamp */}
        <span className="fg-shuimo-seal" aria-hidden="true">
          {isFox ? '靈' : '龍'}
        </span>

        {/* Top badges */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-2.5 py-1 rounded-full bg-white/80 dark:bg-black/45 border border-amber-700/20 dark:border-amber-300/25 backdrop-blur-md text-[11px] font-extrabold text-stone-800 dark:text-amber-50 shadow-sm">
              Lv.{status.level} · {status.stage.title}
            </span>
            {pet.streakDays > 0 && (
              <span className="px-2 py-1 rounded-full bg-[#c8342b] text-amber-50 text-[10.5px] font-extrabold inline-flex items-center gap-0.5 shadow-sm tabular-nums">
                <Flame size={11} /> {pet.streakDays} ngày
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={openConfig}
            aria-label="Cài đặt linh thú"
            className="w-8 h-8 rounded-full bg-white/80 dark:bg-black/45 border border-amber-700/20 dark:border-amber-300/25 backdrop-blur-md flex items-center justify-center text-stone-800 dark:text-amber-50 fg-press shadow-sm"
          >
            <Settings size={15} />
          </button>
        </div>

        {/* Ivory Scroll Plaque Speech Bubble */}
        <div className="relative z-10 flex justify-center mt-2">
          <div className="fg-shuimo-bubble">
            {customBubble || status.speech}
          </div>
        </div>

        {/* Interactive 3D Ink-Wash Spirit Pet */}
        <div className="relative z-10 flex justify-center items-center py-0.5">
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
              size={212}
              bouncing={bouncing}
            />
            {hearts.map((id, i) => (
              <span
                key={id}
                className="fg-pet-heart"
                style={{ left: `${36 + (i % 3) * 14}%` }}
                aria-hidden="true"
              >
                <Heart size={18} className="fill-[#c8342b] text-[#c8342b]" />
              </span>
            ))}
          </button>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-2 text-[11.5px] font-bold">
          <span className="text-stone-800 dark:text-amber-50/95 truncate">
            {pet.name} · <span className="opacity-75 font-semibold">{isFox ? 'Bạch Hồ Thủy Mặc' : 'Thanh Long Vân Ngọc'}</span>
          </span>
          <span
            className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold shrink-0"
            style={{
              background:
                status.mood === 'starving'
                  ? 'rgba(200,52,43,0.18)'
                  : status.mood === 'hungry'
                    ? 'rgba(180,125,30,0.2)'
                    : 'rgba(46,97,90,0.2)',
              color:
                status.mood === 'starving'
                  ? '#b91c1c'
                  : status.mood === 'hungry'
                    ? '#92400e'
                    : '#065f46',
            }}
          >
            {status.moodLabel}
          </span>
        </div>
      </div>

      {/* Stats + Quick Feed Controls */}
      <div className="p-3.5 space-y-3 bg-[var(--glass-surface-strong)]">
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
                      ? '#c8342b'
                      : status.mood === 'hungry'
                        ? '#d97706'
                        : '#2e7d6f',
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
                  background: 'linear-gradient(90deg, #b47d1e, #f5d27a, #c8342b)',
                }}
              />
            </div>
            <p className="text-[10.5px] text-[var(--fg-muted)] tabular-nums truncate">
              {status.nextStage
                ? `Còn ${formatCompact(status.toNextStageVnd)} → ${status.nextStage.title}`
                : 'Đã đạt cảnh giới tối cao!'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {quickAmounts.map(amt => (
            <button
              key={amt}
              type="button"
              onClick={() => quickFeed(amt)}
              className="flex-1 min-w-[78px] h-9 px-2.5 rounded-full text-[12px] font-extrabold text-amber-50 fg-press inline-flex items-center justify-center gap-1 shadow-sm"
              style={{
                background:
                  amt === minBtn
                    ? 'linear-gradient(135deg, #c8342b, #e06d53)'
                    : 'linear-gradient(135deg, #1f4e5f, #3b7c74)',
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
              ? `Nhắc lúc ${pet.reminderTime} (tối thiểu ${formatCompact(pet.dailyMinFeedVnd)}/ngày)`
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
            Số tiền cho ăn sẽ được <strong>cộng thẳng vào Hũ tiết kiệm</strong> của bạn. Linh khí tiết kiệm càng dồi dào, linh thú càng mau hóa thần!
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
      <Sheet open={configSheet} title="Cài đặt Linh thú Thủy Mặc" onClose={() => setConfigSheet(false)}>
        <form onSubmit={saveConfig} className="space-y-3">
          <label className="block space-y-1 text-[12px] font-semibold text-[var(--fg-muted)]">
            <span>Tên linh thú</span>
            <input
              value={editName}
              onChange={e => setEditName(e.target.value)}
              maxLength={24}
              placeholder="VD: Mochi, Thanh Vân..."
              className="lg-input"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-[12px] font-semibold text-[var(--fg-muted)] block">Chọn linh thú 3D Thủy Mặc</span>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['mochi-fox', 'Bạch Hồ Thủy Mặc', 'Cửu vĩ chu sa'],
                ['cloud-dragon', 'Thanh Long Vân Ngọc', 'Ngọc bích Long Châu'],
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
                      background: active ? 'rgba(200,52,43,0.1)' : 'var(--glass-well)',
                      borderColor: active ? '#c8342b' : 'var(--glass-border-outer)',
                    }}
                  >
                    <div className="flex justify-center">
                      <SavingsPetAvatar species={id} stage="legend" mood="happy" size={76} />
                    </div>
                    <p className="text-[12px] font-extrabold text-[var(--fg)] mt-1">{title}</p>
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
            <p className="text-[11px] font-bold text-[var(--fg-muted)]">Cảnh giới tiến hóa theo tổng tiết kiệm</p>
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
 * Compact Chinese Ink-Wash companion card for HomeScreen.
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
    <div className="fg-shuimo-mini rounded-[24px] p-2.5 flex items-center gap-2.5 relative overflow-hidden">
      <button
        type="button"
        onClick={onOpenHabitat}
        aria-label={`Mở khu nuôi linh thú ${pet.name}`}
        className="shrink-0 fg-press relative z-10"
      >
        <SavingsPetAvatar
          species={pet.species}
          stage={status.stage.id}
          mood={status.mood}
          size={72}
        />
      </button>

      <button type="button" onClick={onOpenHabitat} className="min-w-0 flex-1 text-left relative z-10">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[13.5px] font-extrabold text-[var(--fg)] truncate">
            {pet.name}
          </span>
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-600/20">
            Lv.{status.level}
          </span>
          {pet.streakDays > 0 && (
            <span className="text-[10px] font-bold text-[#c8342b] inline-flex items-center gap-0.5 tabular-nums">
              <Flame size={10} /> {pet.streakDays}
            </span>
          )}
        </div>
        <p
          className="text-[11.5px] font-semibold truncate mt-0.5"
          style={{
            color:
              status.mood === 'starving'
                ? '#c8342b'
                : status.mood === 'hungry'
                  ? 'var(--warning)'
                  : 'var(--income)',
          }}
        >
          {hungry
            ? `Đang đói · Cần +${formatCompact(status.remainingTodayVnd)}`
            : `${status.stage.title}`}
        </p>
        <div className="fg-pot-bar mt-1.5" style={{ height: 5 }}>
          <div
            className="fg-pot-fill"
            style={{
              width: `${Math.max(6, status.fullness)}%`,
              background:
                status.mood === 'starving'
                  ? '#c8342b'
                  : status.mood === 'hungry'
                    ? '#d97706'
                    : '#2e7d6f',
            }}
          />
        </div>
      </button>

      {hungry ? (
        <button
          type="button"
          onClick={() => onQuickFeed(status.remainingTodayVnd || pet.dailyMinFeedVnd)}
          className="h-9 px-3 rounded-full text-[11.5px] font-extrabold text-amber-50 shrink-0 fg-press inline-flex items-center gap-1 relative z-10 shadow-sm"
          style={{ background: 'linear-gradient(135deg, #c8342b, #e06d53)' }}
        >
          <Cookie size={13} /> Cho ăn
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenHabitat}
          aria-label="Xem linh thú"
          className="w-8 h-8 rounded-full bg-[var(--glass-well)] flex items-center justify-center text-[var(--fg-muted)] shrink-0 fg-press relative z-10"
        >
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
};
