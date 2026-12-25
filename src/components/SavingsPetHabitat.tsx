import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Box,
  Upload,
  RotateCcw,
} from 'lucide-react';
import { Account, SavingsGoal, SavingsPetSpecies, SavingsPetState } from '../types';
import {
  PetStageId,
  computePetStatus,
  computeTotalSavingsForPet,
  getPetStagesForSpecies,
} from '../services/petEngine';
import {
  CustomPetModelMeta,
  MAX_CUSTOM_GLB_BYTES,
  clearAllCustomPetModels,
  deleteCustomPetModel,
  listCustomPetModels,
  makePetModelKey,
  saveCustomPetModel,
} from '../services/petCustomModelStore';
import { SavingsPetAvatar } from './SavingsPetAvatar';
import { SavingsPet3DViewer } from './SavingsPet3DViewer';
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export const SavingsPetHabitat: React.FC<SavingsPetHabitatProps> = ({
  pet,
  accounts,
  savingsGoals,
  onFeed,
  onTapPet,
  onSavePetConfig,
  onToast,
}) => {
  const [viewMode, setViewMode] = useState<'relief' | 'glb' | '2d'>('relief');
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

  // Custom .glb offline model overrides state
  const [customStageId, setCustomStageId] = useState<PetStageId>('lv1');
  const [customModels, setCustomModels] = useState<CustomPetModelMeta[]>([]);
  const [customBusy, setCustomBusy] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [customModelRevision, setCustomModelRevision] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const totalSavings = useMemo(
    () => computeTotalSavingsForPet(accounts, savingsGoals, pet),
    [accounts, savingsGoals, pet]
  );
  const status = useMemo(() => computePetStatus(pet, totalSavings), [pet, totalSavings]);

  const isFox = pet.species === 'mochi-fox';
  const displayedStage =
    (previewLevel !== null ? status.stages.find(s => s.level === previewLevel) : null) || status.stage;
  const isPreviewing = previewLevel !== null && previewLevel !== status.level;

  const customModelKeys = useMemo(
    () => new Set(customModels.map(m => m.key)),
    [customModels]
  );
  const canShow360 =
    displayedStage.hasBuiltInGlb ||
    customModelKeys.has(makePetModelKey(pet.species, displayedStage.id));

  const refreshCustomModels = async () => {
    const list = await listCustomPetModels();
    setCustomModels(list);
  };

  useEffect(() => {
    void refreshCustomModels();
  }, [customModelRevision]);

  useEffect(() => {
    if (configSheet) {
      void refreshCustomModels();
    }
  }, [configSheet]);

  useEffect(() => {
    if (viewMode === 'glb' && !canShow360) {
      setViewMode('relief');
    }
  }, [viewMode, canShow360]);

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
    window.setTimeout(() => setBouncing(false), 620);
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
    window.setTimeout(() => setBouncing(false), 620);
    window.setTimeout(() => setHearts(prev => prev.filter(x => x !== id)), 1200);
    window.setTimeout(() => setCustomBubble(null), 2800);
  };

  const openConfig = () => {
    setEditName(pet.name);
    setEditSpecies(pet.species);
    setEditMinStr(String(pet.dailyMinFeedVnd));
    setEditRemind(pet.reminderEnabled);
    setEditTime(pet.reminderTime || '20:30');
    setCustomStageId(displayedStage.id);
    setCustomError(null);
    setConfigSheet(true);
  };

  const handleCustomGlbFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCustomError(null);
    if (file.size > MAX_CUSTOM_GLB_BYTES) {
      setCustomError('Kích thước tệp vượt quá giới hạn 25 MB.');
      return;
    }

    setCustomBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const meta = await saveCustomPetModel(editSpecies, customStageId, file.name, buffer);
      await refreshCustomModels();
      setCustomModelRevision(r => r + 1);
      onToast(
        `Đã nạp mô hình 3D tùy chỉnh "${meta.fileName}" cho ${editSpecies === 'cloud-dragon' ? 'Bạch Long' : 'Cửu Vĩ'} ${customStageId.toUpperCase()}!`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể nạp tệp .glb này.';
      setCustomError(msg);
      onToast(msg);
    } finally {
      setCustomBusy(false);
    }
  };

  const handleDeleteCustomModel = async (species: SavingsPetSpecies, stageId: PetStageId) => {
    setCustomBusy(true);
    setCustomError(null);
    try {
      await deleteCustomPetModel(species, stageId);
      await refreshCustomModels();
      setCustomModelRevision(r => r + 1);
      onToast(`Đã khôi phục mô hình 3D mặc định cho ${stageId.toUpperCase()}.`);
    } catch {
      onToast('Không thể xóa mô hình tùy chỉnh.');
    } finally {
      setCustomBusy(false);
    }
  };

  const handleResetAllCustomModels = async () => {
    setCustomBusy(true);
    setCustomError(null);
    try {
      await clearAllCustomPetModels();
      await refreshCustomModels();
      setCustomModelRevision(r => r + 1);
      onToast('Đã khôi phục toàn bộ mô hình 3D gốc.');
    } catch {
      onToast('Không thể khôi phục toàn bộ mô hình.');
    } finally {
      setCustomBusy(false);
    }
  };

  const saveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const minVal = Math.max(1_000, Number(editMinStr.replace(/[^\d]/g, '')) || 20_000);
    const nextSpeciesName =
      editSpecies !== pet.species &&
      (editName.trim() === 'Cửu Vĩ' || editName.trim() === 'Bạch Long' || editName.trim() === 'Mochi')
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
    window.setTimeout(() => setBouncing(false), 620);
    window.setTimeout(() => setCustomBubble(null), 2800);
  };

  const hungryAlert = status.mood === 'hungry' || status.mood === 'starving';
  const minBtn = pet.dailyMinFeedVnd;
  const quickAmounts = Array.from(new Set([minBtn, minBtn * 2, 100_000])).slice(0, 3);
  const foxStages = getPetStagesForSpecies('mochi-fox');
  const dragonStages = getPetStagesForSpecies('cloud-dragon');
  const editStages = getPetStagesForSpecies(editSpecies);

  return (
    <div className="fg-pet-card">
      {/* Full Painterly Modern Shuimo Sanctuary Backdrop */}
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
              ? 'linear-gradient(180deg, rgba(24,16,22,0.56) 0%, rgba(24,16,22,0.28) 46%, rgba(16,13,18,0.88) 100%)'
              : 'linear-gradient(180deg, rgba(11,22,30,0.58) 0%, rgba(11,22,30,0.28) 46%, rgba(10,16,23,0.9) 100%)',
          }}
        />

        {/* Subtle drifting petals / frost motes */}
        <span
          className="fg-petal-drift"
          style={{ left: '14%', background: isFox ? '#f4c6d1' : '#b8dde8' }}
          aria-hidden="true"
        />
        <span
          className="fg-petal-drift"
          style={{ left: '78%', animationDelay: '1.6s', background: isFox ? '#e69aae' : '#7ad6f5' }}
          aria-hidden="true"
        />
        <span
          className="fg-petal-drift"
          style={{ left: '48%', animationDelay: '3.1s', background: '#e7c97a' }}
          aria-hidden="true"
        />

        {/* Traditional Vermilion / Celadon Seal Stamp */}
        <span
          className="fg-shuimo-seal"
          style={{
            background: isFox ? 'rgba(190,52,43,0.92)' : 'rgba(35,90,110,0.92)',
          }}
          aria-hidden="true"
        >
          {isFox ? '狐' : '龍'}
        </span>

        {/* Top Badges + 3D/2D Mode Toggle */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <span className="px-2.5 py-1 rounded-full bg-black/45 border border-amber-200/30 backdrop-blur-md text-[11px] font-extrabold text-amber-100 shadow-sm truncate">
              Lv.{displayedStage.level}/8 · {displayedStage.title}
            </span>
            {pet.streakDays > 0 && (
              <span
                className="px-2 py-1 rounded-full text-amber-50 text-[10.5px] font-extrabold inline-flex items-center gap-0.5 shadow-sm tabular-nums"
                style={{ background: isFox ? '#be342b' : '#235a6e' }}
              >
                <Flame size={11} /> {pet.streakDays} ngày
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="sm-pet-mode-toggle" role="group" aria-label="Chế độ hiển thị linh thú">
              <button
                type="button"
                aria-pressed={viewMode === 'relief'}
                data-active={viewMode === 'relief' || undefined}
                onClick={() => setViewMode('relief')}
              >
                3D
              </button>
              {canShow360 && (
                <button
                  type="button"
                  aria-pressed={viewMode === 'glb'}
                  data-active={viewMode === 'glb' || undefined}
                  onClick={() => setViewMode('glb')}
                >
                  360°
                </button>
              )}
              <button
                type="button"
                aria-pressed={viewMode === '2d'}
                data-active={viewMode === '2d' || undefined}
                onClick={() => setViewMode('2d')}
              >
                2D
              </button>
            </div>

            <button
              type="button"
              onClick={openConfig}
              aria-label="Cài đặt linh thú"
              className="w-8 h-8 rounded-full bg-black/45 border border-amber-200/30 backdrop-blur-md flex items-center justify-center text-amber-50 fg-press shadow-sm"
            >
              <Settings size={15} />
            </button>
          </div>
        </div>

        {/* Speech Bubble / Preview Notice */}
        <div className="relative z-10 flex justify-center mt-2">
          {isPreviewing ? (
            <button
              type="button"
              onClick={() => setPreviewLevel(null)}
              className="px-3 py-1 rounded-full bg-[#d4a853] text-[#11151c] text-[11px] font-extrabold shadow-md fg-press"
            >
              Đang xem trước Lv.{displayedStage.level} · Quay về Lv.{status.level}
            </button>
          ) : (
            <div className="fg-shuimo-glass-bubble">
              {customBubble || status.speech}
            </div>
          )}
        </div>

        {/* Interactive Hero Stage (3D Relief default, optional 360° AI/custom .glb, 2D portrait) */}
        <div className="relative z-10 flex flex-col justify-center items-center py-1.5">
          <div className="relative w-full flex justify-center items-center">
            {viewMode === 'relief' || viewMode === 'glb' ? (
              <SavingsPet3DViewer
                species={pet.species}
                stage={displayedStage.id}
                mood={isPreviewing ? 'happy' : status.mood}
                viewMode={viewMode}
                bouncing={bouncing}
                onTap={handlePetClick}
                customModelRevision={customModelRevision}
              />
            ) : (
              <button
                type="button"
                onClick={handlePetClick}
                aria-label={`Vuốt ve linh thú ${pet.name}`}
                className="relative focus:outline-none fg-press cursor-pointer py-3"
              >
                <SavingsPetAvatar
                  species={pet.species}
                  stage={displayedStage.id}
                  mood={isPreviewing ? 'happy' : status.mood}
                  size={184}
                  bouncing={bouncing}
                />
              </button>
            )}

            {hearts.map((id, i) => (
              <span
                key={id}
                className="fg-pet-heart pointer-events-none"
                style={{ left: `${36 + (i % 3) * 14}%` }}
                aria-hidden="true"
              >
                <Heart size={18} className="fill-[#e0584f] text-[#e0584f]" />
              </span>
            ))}
          </div>

          {viewMode === 'relief' && (
            <p className="sm-pet-3d-hint" aria-hidden="true">
              Nghiêng 3D · Chạm để vuốt ve
            </p>
          )}
          {viewMode === 'glb' && (
            <p className="sm-pet-3d-hint" aria-hidden="true">
              Vuốt xoay 360° · Chạm để vuốt ve
            </p>
          )}
        </div>

        {/* Bottom Caption */}
        <div className="relative z-10 flex items-center justify-between gap-2 text-[11.5px] font-bold">
          <div className="min-w-0">
            <p className="text-[#f7f3ea] truncate drop-shadow">
              {pet.name} ·{' '}
              <span className="text-[#e7c97a]">
                {pet.name.trim().toLowerCase() === (isFox ? 'cửu vĩ' : 'bạch long')
                  ? displayedStage.title
                  : isFox
                    ? 'Cửu Vĩ'
                    : 'Bạch Long'}
              </span>
            </p>
            <p className="text-[10.5px] text-[#f2ede2]/80 font-medium truncate">
              {displayedStage.tagline}
            </p>
          </div>
          <span
            className="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold shrink-0 backdrop-blur-md border"
            style={{
              background:
                status.mood === 'starving'
                  ? 'rgba(190,52,43,0.82)'
                  : status.mood === 'hungry'
                    ? 'rgba(184,137,60,0.82)'
                    : 'rgba(31,122,90,0.82)',
              borderColor: 'rgba(255,248,232,0.34)',
              color: '#fffdf8',
            }}
          >
            {status.moodLabel}
          </span>
        </div>

        {/* Interactive 8-Stage Evolution Track (Lv.1 → Lv.8) */}
        <div className="relative z-10 mt-3 pt-2.5 border-t border-amber-100/20">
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
                  <div
                    className="relative w-12 h-12 rounded-full overflow-hidden border-2 transition"
                    style={{
                      borderColor: isSelected
                        ? '#d4a853'
                        : unlocked
                          ? isFox
                            ? 'rgba(224,88,79,0.82)'
                            : 'rgba(82,163,146,0.85)'
                          : 'rgba(242,237,226,0.24)',
                      boxShadow: isSelected ? '0 0 14px rgba(212,168,83,0.75)' : 'none',
                    }}
                  >
                    <img
                      src={st.imageSrc}
                      alt=""
                      aria-hidden="true"
                      className="w-full h-full object-cover"
                      style={{ filter: unlocked || isSelected ? 'none' : 'grayscale(0.6) brightness(0.62)' }}
                    />
                    {!unlocked && (
                      <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-black/70 flex items-center justify-center text-white/85">
                        <Lock size={9} />
                      </span>
                    )}
                  </div>
                  <span className="text-[9.5px] font-extrabold text-[#e7c97a] leading-none mt-1 tabular-nums">
                    Lv.{st.level}
                  </span>
                  <span className="text-[9px] font-semibold text-[#f2ede2]/85 leading-tight truncate max-w-[58px]">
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
                  <AlertTriangle
                    size={11}
                    style={{ color: status.mood === 'starving' ? 'var(--expense)' : 'var(--warning)' }}
                  />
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
                <Sparkles size={11} style={{ color: 'var(--accent-2)' }} /> Tiến hóa
              </span>
              <span className="tabular-nums text-[var(--fg)]">{status.progressPct}%</span>
            </div>
            <div className="fg-pot-bar" style={{ height: 7 }}>
              <div
                className="fg-pot-fill"
                style={{
                  width: `${Math.max(4, status.progressPct)}%`,
                  background: isFox
                    ? 'linear-gradient(90deg, #be342b, #e07b82, #d4a853)'
                    : 'linear-gradient(90deg, #235a6e, #52a392, #d4a853)',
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
              className="flex-1 min-w-[78px] h-9 px-2.5 rounded-full text-[12px] font-extrabold text-[#fffdf8] fg-press inline-flex items-center justify-center gap-1 shadow-sm"
              style={{
                background:
                  amt === minBtn
                    ? isFox
                      ? 'linear-gradient(135deg, #be342b, #d85a4e)'
                      : 'linear-gradient(135deg, #235a6e, #3f8a8e)'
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
            Số tiền cho ăn sẽ được <strong>cộng thẳng vào Hũ tiết kiệm</strong> của bạn. Càng tiết kiệm nhiều, linh thú càng mau tiến hóa qua 8 hình dáng 3D tuyệt đẹp!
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

      {/* Pet Config & Custom 3D .glb Importer Sheet */}
      <Sheet open={configSheet} title="Chọn & Cài đặt Linh thú" onClose={() => setConfigSheet(false)}>
        <form onSubmit={saveConfig} className="space-y-3.5">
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
            <span className="text-[12px] font-semibold text-[var(--fg-muted)] block">
              Chọn loài linh thú (8 hình dáng 3D riêng)
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {([
                { id: 'mochi-fox' as const, title: 'Cửu Vĩ', sub: 'Hồng anh đào · 9 đuôi', img: foxStages[7].imageSrc, ring: '#be342b' },
                { id: 'cloud-dragon' as const, title: 'Bạch Long', sub: 'Rồng trắng · Lam ngọc', img: dragonStages[7].imageSrc, ring: '#235a6e' },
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
                    <div
                      className="w-20 h-20 mx-auto rounded-full overflow-hidden border-2 shadow-md"
                      style={{ borderColor: opt.ring }}
                    >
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
                    color: Number(editMinStr) === p ? '#fffdf8' : 'var(--fg)',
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

          {/* Custom 3D .glb Importer Section */}
          <div className="rounded-2xl p-3 bg-[var(--glass-well)] border border-[var(--glass-border-outer)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-extrabold text-[var(--fg)]">
                <Box size={14} style={{ color: 'var(--accent-2)' }} />
                Mô hình 3D (.glb) tùy chỉnh
              </span>
              {customModels.length > 0 && (
                <button
                  type="button"
                  disabled={customBusy}
                  onClick={() => void handleResetAllCustomModels()}
                  className="text-[10.5px] font-bold text-[var(--expense)] inline-flex items-center gap-1 fg-press"
                >
                  <RotateCcw size={11} /> Khôi phục tất cả
                </button>
              )}
            </div>
            <p className="text-[11px] text-[var(--fg-muted)] leading-relaxed">
              Nhập tệp <strong>.glb</strong> (Meshy / Tripo3D / Blender, tối đa 25 MB) để mở chế độ xoay <strong>360°</strong> cho bất kỳ cấp độ Lv.1–Lv.8 nào.
            </p>

            <div className="flex items-center gap-2">
              <select
                aria-label="Chọn cấp độ áp dụng mô hình 3D"
                value={customStageId}
                onChange={e => setCustomStageId(e.target.value as PetStageId)}
                className="lg-input text-[12px] flex-1"
                style={{ height: 38, paddingTop: 0, paddingBottom: 0 }}
              >
                {editStages.map(st => (
                  <option key={st.id} value={st.id}>
                    Lv.{st.level} · {st.title}{st.hasBuiltInGlb ? ' (có sẵn 360°)' : ''}
                  </option>
                ))}
              </select>

              <input
                ref={fileInputRef}
                type="file"
                accept=".glb,model/gltf-binary"
                onChange={e => void handleCustomGlbFile(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={customBusy}
                onClick={() => fileInputRef.current?.click()}
                className="h-[38px] px-3 rounded-full text-[11.5px] font-extrabold inline-flex items-center gap-1.5 border shrink-0 fg-press"
                style={{
                  background: 'var(--accent)',
                  borderColor: 'var(--accent)',
                  color: '#fffdf8',
                }}
              >
                <Upload size={13} /> {customBusy ? 'Đang nạp...' : 'Nhập .glb'}
              </button>
            </div>

            {customError && (
              <p className="text-[11px] font-semibold text-[var(--expense)]">{customError}</p>
            )}

            {customModels.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-[var(--glass-border-outer)]">
                <p className="text-[10.5px] font-bold text-[var(--fg-muted)]">
                  Đang dùng tùy chỉnh ({customModels.length}):
                </p>
                {customModels.map(item => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 text-[11px] bg-[var(--glass-surface)] border border-[var(--glass-border-outer)] rounded-xl px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[var(--fg)] truncate">
                        {item.species === 'cloud-dragon' ? 'Bạch Long' : 'Cửu Vĩ'} · {item.stageId.toUpperCase()}
                      </p>
                      <p className="text-[10px] text-[var(--fg-muted)] truncate tabular-nums">
                        {item.fileName} ({formatBytes(item.sizeBytes)})
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={customBusy}
                      onClick={() => void handleDeleteCustomModel(item.species, item.stageId)}
                      className="text-[10.5px] font-bold text-[var(--expense)] inline-flex items-center gap-0.5 shrink-0 fg-press"
                    >
                      <RotateCcw size={11} /> Gốc
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl p-2.5 bg-[var(--glass-well)] border border-[var(--glass-border-outer)] space-y-1 max-h-40 overflow-y-auto">
            <p className="text-[11px] font-bold text-[var(--fg-muted)]">
              8 cảnh giới tiến hóa ({editSpecies === 'cloud-dragon' ? 'Bạch Long' : 'Cửu Vĩ'})
            </p>
            <div className="grid grid-cols-1 gap-1 text-[11px] text-[var(--fg)] tabular-nums">
              {editStages.map(st => (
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
 * Compact Modern Shuimo Spirit Pet Companion Card for HomeScreen (lightweight 2D avatar).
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
        borderColor: 'var(--glass-border-outer)',
        background: 'var(--glass-surface-strong)',
      }}
    >
      <img
        src={status.stage.heroBackdropSrc}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isFox
            ? 'linear-gradient(120deg, rgba(190,52,43,0.12), rgba(212,168,83,0.08), transparent)'
            : 'linear-gradient(120deg, rgba(35,90,110,0.14), rgba(82,163,146,0.08), transparent)',
        }}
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
            className="text-[10px] font-bold px-1.5 py-0.5 rounded-full text-[#fffdf8]"
            style={{ background: isFox ? '#be342b' : '#235a6e' }}
          >
            Lv.{status.level}/8
          </span>
          {pet.streakDays > 0 && (
            <span className="text-[10px] font-bold text-[var(--expense)] inline-flex items-center gap-0.5 tabular-nums">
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
            : `${status.stage.title}`}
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
          className="h-9 px-3 rounded-full text-[11.5px] font-extrabold text-[#fffdf8] shrink-0 fg-press inline-flex items-center gap-1 relative z-10 shadow-sm"
          style={{
            background: isFox
              ? 'linear-gradient(135deg, #be342b, #d85a4e)'
              : 'linear-gradient(135deg, #235a6e, #3f8a8e)',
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
