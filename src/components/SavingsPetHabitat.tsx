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
  Lock,
} from 'lucide-react';
import { Account, SavingsGoal, SavingsPetSpecies, SavingsPetState } from '../types';
import {
  computePetStatus,
  computeTotalSavingsForPet,
  getPetStagesForSpecies,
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
  const [previewLevel, setPreviewLevel] = useState<number | null>(null);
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

  const isFox = pet.species === 'mochi-fox';
  const displayedStage =
    (previewLevel !== null ? status.stages.find(s => s.level === previewLevel) : null) || status.stage;
  const isPreviewing = previewLevel !== null && previewLevel !== status.level;

  const handlePetClick = () => {
    setBouncing(true);
    const id = Date.now() + Math.random();
    setHearts(prev => [...prev.slice(-4), id]);
    const lines = [
      `Linh khí dâng tràn! ${pet.name} cảm ơn chủ nhân 💕`,
      `Tích tiểu thành đại, ${pet.name} sắp đột phá cảnh giới mới!`,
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
    setPreviewLevel(null);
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
    const nextSpeciesName =
      editSpecies !== pet.species && (editName.trim() === 'Cửu Vĩ' || editName.trim() === 'Bạch Long' || editName.trim() === 'Mochi')
        ? editSpecies === 'cloud-dragon'
          ? 'Bạch Long'
          : 'Cửu Vĩ'
        : editName.trim() || (editSpecies === 'cloud-dragon' ? 'Bạch Long' : 'Cửu Vĩ');

    onSavePetConfig({
      ...pet,
      name: nextSpeciesName,
      species: editSpecies,
      dailyMinFeedVnd: minVal,
      reminderEnabled: editRemind,
      reminderTime: editTime || '20:30',
    });
    setPreviewLevel(null);
    setConfigSheet(false);
    onToast(`Đã chuyển sang ${editSpecies === 'cloud-dragon' ? 'Bạch Long' : 'Cửu Vĩ'} (${nextSpeciesName})!`);
  };

  const submitCustomFeed = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(feedAmtStr.replace(/[^\d]/g, '')) || 0;
    if (amt <= 0) {
      onToast('Nhập số tiền tiết kiệm hợp lệ.');
      return;
    }
    onFeed(amt, feedGoalId || savingsGoals[0]?.id);
    setPreviewLevel(null);
    setFeedSheet(false);
    setBouncing(true);
    setCustomBubble(`Măm măm +${formatCompact(amt)} linh khí! 🥰`);
    window.setTimeout(() => setBouncing(false), 560);
    window.setTimeout(() => setCustomBubble(null), 2800);
  };

  const hungryAlert = status.mood === 'hungry' || status.mood === 'starving';
  const minBtn = pet.dailyMinFeedVnd;
  const quickAmounts = Array.from(new Set([minBtn, minBtn * 2, 100_000])).slice(0, 3);
  const foxStages = getPetStagesForSpecies('mochi-fox');
  const dragonStages = getPetStagesForSpecies('cloud-dragon');

  return (
    <div className="fg-pet-card">
      {/* Full Painterly Sanctuary Backdrop (Cửu Vĩ Sakura Twilight / Bạch Long Ice Mist) */}
      <div className="fg-shuimo-hero-stage">
        <img
          src={status.stage.heroBackdropSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: isFox
              ? 'linear-gradient(180deg, rgba(28,15,28,0.48) 0%, rgba(28,15,28,0.22) 45%, rgba(20,12,24,0.82) 100%)'
              : 'linear-gradient(180deg, rgba(8,22,42,0.52) 0%, rgba(8,22,42,0.22) 45%, rgba(6,16,32,0.84) 100%)',
          }}
        />

        {/* Subtle drifting petals / frost motes */}
        <span className="fg-petal-drift" style={{ left: '14%', background: isFox ? '#fbcfe8' : '#bae6fd' }} aria-hidden="true" />
        <span className="fg-petal-drift" style={{ left: '78%', animationDelay: '1.6s', background: isFox ? '#fda4af' : '#7dd3fc' }} aria-hidden="true" />
        <span className="fg-petal-drift" style={{ left: '48%', animationDelay: '3.1s', background: '#fef08a' }} aria-hidden="true" />

        {/* Traditional Vermilion / Mineral Seal Stamp */}
        <span
          className="fg-shuimo-seal"
          style={{ background: isFox ? 'rgba(200,52,43,0.92)' : 'rgba(2,132,199,0.92)' }}
          aria-hidden="true"
        >
          {isFox ? '狐' : '龍'}
        </span>

        {/* Top Badges */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-2.5 py-1 rounded-full bg-black/45 border border-white/30 backdrop-blur-md text-[11px] font-extrabold text-amber-100 shadow-sm">
              Lv.{displayedStage.level}/8 · {displayedStage.title}
            </span>
            {pet.streakDays > 0 && (
              <span
                className="px-2 py-1 rounded-full text-amber-50 text-[10.5px] font-extrabold inline-flex items-center gap-0.5 shadow-sm tabular-nums"
                style={{ background: isFox ? '#c8342b' : '#0284c7' }}
              >
                <Flame size={11} /> {pet.streakDays} ngày
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={openConfig}
            aria-label="Cài đặt linh thú"
            className="w-8 h-8 rounded-full bg-black/45 border border-white/30 backdrop-blur-md flex items-center justify-center text-white fg-press shadow-sm"
          >
            <Settings size={15} />
          </button>
        </div>

        {/* Speech Bubble / Preview Notice */}
        <div className="relative z-10 flex justify-center mt-2">
          {isPreviewing ? (
            <button
              type="button"
              onClick={() => setPreviewLevel(null)}
              className="px-3 py-1 rounded-full bg-amber-400/90 text-slate-950 text-[11px] font-extrabold shadow-md fg-press"
            >
              Đang xem trước Lv.{displayedStage.level} · Quay về Lv.{status.level}
            </button>
          ) : (
            <div className="fg-shuimo-glass-bubble">
              {customBubble || status.speech}
            </div>
          )}
        </div>

        {/* Interactive Painterly Portrait Stage */}
        <div className="relative z-10 flex justify-center items-center py-3">
          <button
            type="button"
            onClick={handlePetClick}
            aria-label={`Vuốt ve linh thú ${pet.name}`}
            className="relative focus:outline-none fg-press cursor-pointer"
          >
            <SavingsPetAvatar
              species={pet.species}
              stage={displayedStage.id}
              mood={isPreviewing ? 'happy' : status.mood}
              size={184}
              bouncing={bouncing}
            />
            {hearts.map((id, i) => (
              <span
                key={id}
                className="fg-pet-heart"
                style={{ left: `${36 + (i % 3) * 14}%` }}
                aria-hidden="true"
              >
                <Heart size={18} className="fill-rose-400 text-rose-400" />
              </span>
            ))}
          </button>
        </div>

        {/* Bottom Caption */}
        <div className="relative z-10 flex items-center justify-between gap-2 text-[11.5px] font-bold">
          <div className="min-w-0">
            <p className="text-white truncate drop-shadow">
              {pet.name} · <span className="text-amber-200">{isFox ? 'Cửu Vĩ' : 'Bạch Long'}</span>
            </p>
            <p className="text-[10.5px] text-white/80 font-medium truncate">
              {displayedStage.tagline}
            </p>
          </div>
          <span
            className="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold shrink-0 backdrop-blur-md border"
            style={{
              background:
                status.mood === 'starving'
                  ? 'rgba(225,29,72,0.75)'
                  : status.mood === 'hungry'
                    ? 'rgba(217,119,6,0.75)'
                    : 'rgba(5,150,105,0.75)',
              borderColor: 'rgba(255,255,255,0.35)',
              color: '#ffffff',
            }}
          >
            {status.moodLabel}
          </span>
        </div>

        {/* Interactive 8-Stage Evolution Track (Lv.1 → Lv.8) */}
        <div className="relative z-10 mt-3 pt-2.5 border-t border-white/20">
          <div className="flex items-center justify-between text-[10.5px] font-bold text-amber-100/90 mb-1.5 px-0.5">
            <span>Tiến hóa 8 giai đoạn (Lv.1 → Lv.8)</span>
            <span className="tabular-nums opacity-85">Chạm để xem trước</span>
          </div>
          <div className="fg-evo-strip" role="group" aria-label="8 giai đoạn tiến hóa linh thú">
            {status.stages.map(st => {
              const unlocked = st.level <= status.level;
              const isSelected = st.level === displayedStage.level;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setPreviewLevel(st.level === status.level ? null : st.level)}
                  aria-pressed={isSelected}
                  aria-label={`Lv.${st.level} ${st.title}`}
                  className="fg-evo-node fg-press"
                  data-unlocked={unlocked || undefined}
                  data-active={isSelected || undefined}
                >
                  <div className="relative w-12 h-12 rounded-full overflow-hidden border-2 transition"
                    style={{
                      borderColor: isSelected
                        ? '#fde68a'
                        : unlocked
                          ? isFox
                            ? 'rgba(251,113,133,0.8)'
                            : 'rgba(56,189,248,0.8)'
                          : 'rgba(255,255,255,0.24)',
                      boxShadow: isSelected ? '0 0 14px rgba(253,230,138,0.75)' : 'none',
                    }}
                  >
                    <img
                      src={st.imageSrc}
                      alt=""
                      aria-hidden="true"
                      className="w-full h-full object-cover"
                      style={{ filter: unlocked || isSelected ? 'none' : 'grayscale(0.55) brightness(0.62)' }}
                    />
                    {!unlocked && (
                      <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-black/70 flex items-center justify-center text-white/85">
                        <Lock size={9} />
                      </span>
                    )}
                  </div>
                  <span className="text-[9.5px] font-extrabold text-amber-200 leading-none mt-1 tabular-nums">
                    Lv.{st.level}
                  </span>
                  <span className="text-[9px] font-semibold text-white/85 leading-tight truncate max-w-[58px]">
                    {st.title}
                  </span>
                </button>
              );
            })}
          </div>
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
                      ? '#e11d48'
                      : status.mood === 'hungry'
                        ? '#d97706'
                        : '#059669',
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
                  background: isFox
                    ? 'linear-gradient(90deg, #f43f5e, #fb7185, #fde68a)'
                    : 'linear-gradient(90deg, #0284c7, #38bdf8, #fde68a)',
                }}
              />
            </div>
            <p className="text-[10.5px] text-[var(--fg-muted)] tabular-nums truncate">
              {status.nextStage
                ? `Còn ${formatCompact(status.toNextStageVnd)} → Lv.${status.nextStage.level}`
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
              className="flex-1 min-w-[78px] h-9 px-2.5 rounded-full text-[12px] font-extrabold text-white fg-press inline-flex items-center justify-center gap-1 shadow-sm"
              style={{
                background:
                  amt === minBtn
                    ? isFox
                      ? 'linear-gradient(135deg, #e11d48, #fb7185)'
                      : 'linear-gradient(135deg, #0284c7, #38bdf8)'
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
              ? `Nhắc lúc ${pet.reminderTime} (${formatCompact(pet.dailyMinFeedVnd)}/ngày)`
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
            Số tiền cho ăn sẽ được <strong>cộng thẳng vào Hũ tiết kiệm</strong> của bạn. Càng tiết kiệm nhiều, linh thú càng mau tiến hóa qua 8 hình dáng tuyệt đẹp!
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
      <Sheet open={configSheet} title="Chọn & Cài đặt Linh thú" onClose={() => setConfigSheet(false)}>
        <form onSubmit={saveConfig} className="space-y-3">
          <label className="block space-y-1 text-[12px] font-semibold text-[var(--fg-muted)]">
            <span>Tên linh thú</span>
            <input
              value={editName}
              onChange={e => setEditName(e.target.value)}
              maxLength={24}
              placeholder="VD: Cửu Vĩ, Bạch Long..."
              className="lg-input"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-[12px] font-semibold text-[var(--fg-muted)] block">Chọn loài linh thú (8 hình dáng riêng)</span>
            <div className="grid grid-cols-2 gap-2.5">
              {([
                { id: 'mochi-fox' as const, title: 'Cửu Vĩ', sub: 'Hồng anh đào · 9 đuôi', img: foxStages[7].imageSrc, ring: '#f43f5e' },
                { id: 'cloud-dragon' as const, title: 'Bạch Long', sub: 'Rồng trắng · Lam ngọc', img: dragonStages[7].imageSrc, ring: '#0ea5e9' },
              ]).map(opt => {
                const active = editSpecies === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setEditSpecies(opt.id)}
                    className="p-2.5 rounded-2xl border-2 text-center transition fg-press"
                    style={{
                      background: active ? `${opt.ring}18` : 'var(--glass-well)',
                      borderColor: active ? opt.ring : 'var(--glass-border-outer)',
                    }}
                  >
                    <div className="w-20 h-20 mx-auto rounded-full overflow-hidden border-2 shadow-md" style={{ borderColor: opt.ring }}>
                      <img src={opt.img} alt={opt.title} className="w-full h-full object-cover" />
                    </div>
                    <p className="text-[13px] font-extrabold text-[var(--fg)] mt-1.5">{opt.title}</p>
                    <p className="text-[10.5px] text-[var(--fg-muted)]">{opt.sub}</p>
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

          <div className="rounded-2xl p-2.5 bg-[var(--glass-well)] border border-[var(--glass-border-outer)] space-y-1 max-h-40 overflow-y-auto">
            <p className="text-[11px] font-bold text-[var(--fg-muted)]">8 cảnh giới tiến hóa ({editSpecies === 'cloud-dragon' ? 'Bạch Long' : 'Cửu Vĩ'})</p>
            <div className="grid grid-cols-1 gap-1 text-[11px] text-[var(--fg)] tabular-nums">
              {getPetStagesForSpecies(editSpecies).map(st => (
                <div key={st.id} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <img src={st.imageSrc} alt="" className="w-5 h-5 rounded-full object-cover" />
                    Lv.{st.level} · {st.title}
                  </span>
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
 * Compact Painterly Spirit Pet Companion Card for HomeScreen.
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
  const isFox = pet.species === 'mochi-fox';

  return (
    <div
      className="rounded-[24px] p-2.5 flex items-center gap-2.5 relative overflow-hidden border shadow-md"
      style={{
        borderColor: isFox ? 'rgba(244,63,94,0.32)' : 'rgba(14,165,233,0.32)',
        background: isFox
          ? 'linear-gradient(120deg, rgba(255,241,242,0.92), rgba(254,243,199,0.82))'
          : 'linear-gradient(120deg, rgba(224,242,254,0.92), rgba(224,231,255,0.84))',
      }}
    >
      <img
        src={status.stage.heroBackdropSrc}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover opacity-22 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="hidden dark:block absolute inset-0 bg-[#0b1322]/78 pointer-events-none"
      />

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
          size={62}
        />
      </button>

      <button type="button" onClick={onOpenHabitat} className="min-w-0 flex-1 text-left relative z-10">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[13.5px] font-extrabold text-[var(--fg)] truncate">
            {pet.name}
          </span>
          <span
            className="text-[10px] font-bold px-1.5 py-0.5 rounded-full text-white"
            style={{ background: isFox ? '#e11d48' : '#0284c7' }}
          >
            Lv.{status.level}/8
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
                ? '#e11d48'
                : status.mood === 'hungry'
                  ? '#b45309'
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
                  ? '#e11d48'
                  : status.mood === 'hungry'
                    ? '#d97706'
                    : '#059669',
            }}
          />
        </div>
      </button>

      {hungry ? (
        <button
          type="button"
          onClick={() => onQuickFeed(status.remainingTodayVnd || pet.dailyMinFeedVnd)}
          className="h-9 px-3 rounded-full text-[11.5px] font-extrabold text-white shrink-0 fg-press inline-flex items-center gap-1 relative z-10 shadow-sm"
          style={{
            background: isFox
              ? 'linear-gradient(135deg, #e11d48, #fb7185)'
              : 'linear-gradient(135deg, #0284c7, #38bdf8)',
          }}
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
