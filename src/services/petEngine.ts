import { Account, SavingsGoal, SavingsPetSpecies, SavingsPetState } from '../types';

export type PetStageId = 'lv1' | 'lv2' | 'lv3' | 'lv4' | 'lv5' | 'lv6' | 'lv7' | 'lv8';
export type PetMood = 'ecstatic' | 'happy' | 'hungry' | 'starving' | 'sleeping';

export interface PetStageDef {
  id: PetStageId;
  level: number;
  title: string;
  minSavingsVnd: number;
  tagline: string;
  imageSrc: string;
  cutoutSrc: string;
  modelSrc: string;
  hasBuiltInGlb: boolean;
  heroBackdropSrc: string;
}

const BUILTIN_GLB_STAGES = new Set<string>(['fox-lv3', 'fox-lv4', 'fox-lv8']);

const STAGE_THRESHOLDS: { id: PetStageId; level: number; minSavingsVnd: number }[] = [
  { id: 'lv1', level: 1, minSavingsVnd: 0 },
  { id: 'lv2', level: 2, minSavingsVnd: 300_000 },
  { id: 'lv3', level: 3, minSavingsVnd: 1_000_000 },
  { id: 'lv4', level: 4, minSavingsVnd: 3_000_000 },
  { id: 'lv5', level: 5, minSavingsVnd: 7_000_000 },
  { id: 'lv6', level: 6, minSavingsVnd: 15_000_000 },
  { id: 'lv7', level: 7, minSavingsVnd: 35_000_000 },
  { id: 'lv8', level: 8, minSavingsVnd: 80_000_000 },
];

const FOX_META: { title: string; tagline: string }[] = [
  { title: 'Ấu Thú', tagline: 'Hồ ly bé xinh mới chào đời' },
  { title: 'Thú Non', tagline: 'Bắt đầu hấp thụ linh khí tiết kiệm' },
  { title: 'Hồ Ly Con', tagline: 'Đuôi hồng anh đào bắt đầu nở rộ' },
  { title: 'Hồ Ly Linh', tagline: 'Linh khí tỏa sáng, ba đuôi tung bay' },
  { title: 'Cửu Vĩ Tinh', tagline: 'Đeo vòng ngọc chu sa, bộ lông óng ánh' },
  { title: 'Cửu Vĩ Nguyệt', tagline: 'Đón ánh trăng rằm, bảy đuôi phiêu dật' },
  { title: 'Cửu Vĩ Tiên', tagline: 'Chạm ngưỡng tiên giới, hồng hoa rực rỡ' },
  { title: 'Cửu Vĩ Thần', tagline: 'Cửu Vĩ hoàng kim thần thánh tối cao' },
];

const DRAGON_META: { title: string; tagline: string }[] = [
  { title: 'Ấu Thú', tagline: 'Bé rồng nhỏ dễ thương mới nở' },
  { title: 'Thú Non', tagline: 'Vảy ngọc lam dần ánh sáng xanh' },
  { title: 'Tiểu Long', tagline: 'Sừng non mọc lên, râu rồng uốn lượn' },
  { title: 'Thanh Long', tagline: 'Thần khí thanh lam cuộn quanh mây' },
  { title: 'Huyền Long', tagline: 'Triệu hồi Long Châu lam ngọc phát sáng' },
  { title: 'Thiên Long', tagline: 'Vượt mây cưỡi gió, uy phong rạng ngời' },
  { title: 'Hoàng Long', tagline: 'Chuyển sắc hoàng kim, tụ hội tài lộc' },
  { title: 'Thái Hư Long', tagline: 'Thần long tối thượng trấn giữ thịnh vượng' },
];

export function getPetStagesForSpecies(species: SavingsPetSpecies): PetStageDef[] {
  const isDragon = species === 'cloud-dragon';
  const prefix = isDragon ? 'dragon' : 'fox';
  const metaList = isDragon ? DRAGON_META : FOX_META;
  const heroBackdropSrc = `/art/pet/${prefix}-hero.jpg`;

  return STAGE_THRESHOLDS.map((t, idx) => ({
    ...t,
    title: metaList[idx].title,
    tagline: metaList[idx].tagline,
    imageSrc: `/art/pet/${prefix}-lv${t.level}.jpg`,
    cutoutSrc: `/art/pet/cutout/${prefix}-lv${t.level}.png`,
    modelSrc: `/models/pet/${prefix}-lv${t.level}.glb`,
    hasBuiltInGlb: BUILTIN_GLB_STAGES.has(`${prefix}-lv${t.level}`),
    heroBackdropSrc,
  }));
}

export const PET_STAGES: PetStageDef[] = getPetStagesForSpecies('mochi-fox');

export const DEFAULT_SAVINGS_PET: SavingsPetState = {
  name: 'Cửu Vĩ',
  species: 'mochi-fox',
  dailyMinFeedVnd: 20_000,
  reminderEnabled: true,
  reminderTime: '20:30',
  todayFedVnd: 0,
  totalFedVnd: 0,
  streakDays: 0,
  petTaps: 0,
  feedHistory: [],
};

export function localDayKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dayDiff(fromKey: string | undefined, toKey: string): number {
  if (!fromKey || !/^\d{4}-\d{2}-\d{2}$/.test(fromKey)) return 999;
  const a = Date.parse(`${fromKey}T00:00:00Z`);
  const b = Date.parse(`${toKey}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function computeTotalSavingsForPet(
  accounts: Account[],
  savingsGoals: SavingsGoal[],
  pet: SavingsPetState
): number {
  const goalSum = savingsGoals.reduce((s, g) => s + Math.max(0, g.currentAmount || 0), 0);
  const accSum = accounts
    .filter(a => !a.deletedAt && a.type === 'savings' && a.balance > 0)
    .reduce((s, a) => s + a.balance, 0);
  return Math.max(goalSum + accSum, pet.totalFedVnd || 0);
}

export interface PetComputedStatus {
  stages: PetStageDef[];
  stage: PetStageDef;
  stageIndex: number;
  nextStage: PetStageDef | null;
  progressPct: number;
  toNextStageVnd: number;
  level: number;
  totalSavingsVnd: number;
  dailyMinFeedVnd: number;
  todayFedVnd: number;
  remainingTodayVnd: number;
  metDailyMin: boolean;
  daysSinceFed: number;
  fullness: number; // 0..100
  mood: PetMood;
  moodLabel: string;
  speech: string;
}

export function computePetStatus(
  pet: SavingsPetState,
  totalSavingsVnd: number,
  now: Date = new Date()
): PetComputedStatus {
  const stages = getPetStagesForSpecies(pet.species);
  const safeTotal = Math.max(0, Math.round(totalSavingsVnd || 0));
  let stageIndex = 0;
  for (let i = stages.length - 1; i >= 0; i--) {
    if (safeTotal >= stages[i].minSavingsVnd) {
      stageIndex = i;
      break;
    }
  }
  const stage = stages[stageIndex];
  const nextStage = stageIndex < stages.length - 1 ? stages[stageIndex + 1] : null;
  const progressPct = nextStage
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(((safeTotal - stage.minSavingsVnd) / Math.max(1, nextStage.minSavingsVnd - stage.minSavingsVnd)) * 100)
        )
      )
    : 100;
  const toNextStageVnd = nextStage ? Math.max(0, nextStage.minSavingsVnd - safeTotal) : 0;

  const today = localDayKey(now);
  const dailyMin = Math.max(1_000, Math.round(pet.dailyMinFeedVnd || 20_000));
  const todayFedVnd = pet.todayFedDate === today ? Math.max(0, pet.todayFedVnd || 0) : 0;
  const remainingTodayVnd = Math.max(0, dailyMin - todayFedVnd);
  const metDailyMin = todayFedVnd >= dailyMin;
  const daysSinceFed = pet.lastFedDate ? dayDiff(pet.lastFedDate, today) : 999;

  let fullness: number;
  if (metDailyMin) {
    const bonus = Math.min(20, Math.round(((todayFedVnd - dailyMin) / dailyMin) * 20));
    fullness = Math.min(100, 80 + bonus);
  } else if (todayFedVnd > 0) {
    fullness = Math.min(78, 30 + Math.round((todayFedVnd / dailyMin) * 48));
  } else if (daysSinceFed === 1) {
    fullness = 45;
  } else if (daysSinceFed === 2) {
    fullness = 22;
  } else {
    fullness = 12;
  }

  const hour = now.getHours();
  let mood: PetMood;
  let moodLabel: string;
  let speech: string;

  const fmt = (n: number) => `${new Intl.NumberFormat('vi-VN').format(n)}₫`;

  if (todayFedVnd >= dailyMin * 2) {
    mood = 'ecstatic';
    moodLabel = 'Phấn khích · Siêu no';
    speech = `Linh khí dồi dào! ${pet.name} sắp đột phá cảnh giới mới ✨`;
  } else if (metDailyMin) {
    if (hour >= 23 || hour < 5) {
      mood = 'sleeping';
      moodLabel = 'Ngủ ngon · Đã ăn đủ';
      speech = 'Zzz... Linh khí viên mãn, chúc chủ nhân ngủ ngon!';
    } else {
      mood = 'happy';
      moodLabel = 'Vui vẻ · Đã ăn đủ';
      speech = `Hôm nay ${pet.name} no căng rồi! Chuỗi ${Math.max(1, pet.streakDays)} ngày 🔥`;
    }
  } else if (daysSinceFed >= 2 && todayFedVnd === 0) {
    mood = 'starving';
    moodLabel = 'Rất đói · Mau cho ăn!';
    speech = `Huhu bụng ${pet.name} kêu ọc ọc rồi... Cho ăn tối thiểu ${fmt(dailyMin)} đi mà 🥺`;
  } else {
    mood = 'hungry';
    moodLabel = 'Đang đói nhẹ';
    speech =
      todayFedVnd > 0
        ? `Cố chút nữa! Cho ${pet.name} thêm ${fmt(remainingTodayVnd)} để đủ bữa hôm nay.`
        : `Hôm nay chưa ăn nè! Nạp tối thiểu ${fmt(dailyMin)} cho ${pet.name} nha.`;
  }

  return {
    stages,
    stage,
    stageIndex,
    nextStage,
    progressPct,
    toNextStageVnd,
    level: stage.level,
    totalSavingsVnd: safeTotal,
    dailyMinFeedVnd: dailyMin,
    todayFedVnd,
    remainingTodayVnd,
    metDailyMin,
    daysSinceFed,
    fullness,
    mood,
    moodLabel,
    speech,
  };
}

export function applyPetFeed(
  pet: SavingsPetState,
  amount: number,
  goalId?: string,
  now: Date = new Date()
): SavingsPetState {
  const safeAmt = Math.max(0, Math.round(amount));
  if (safeAmt <= 0) return pet;

  const today = localDayKey(now);
  const dailyMin = Math.max(1_000, Math.round(pet.dailyMinFeedVnd || 20_000));
  const prevTodayFed = pet.todayFedDate === today ? Math.max(0, pet.todayFedVnd || 0) : 0;
  const nextTodayFed = prevTodayFed + safeAmt;
  const wasMet = prevTodayFed >= dailyMin;
  const nowMet = nextTodayFed >= dailyMin;

  let nextStreak = pet.streakDays || 0;
  if (!wasMet && nowMet) {
    const gap = dayDiff(pet.lastFedDate, today);
    nextStreak = gap <= 1 ? nextStreak + 1 : 1;
  }

  const logEntry = {
    id: `feed_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    amount: safeAmt,
    date: today,
    goalId,
    createdAt: now.toISOString(),
  };

  return {
    ...pet,
    todayFedDate: today,
    todayFedVnd: nextTodayFed,
    lastFedDate: today,
    lastFedAt: now.toISOString(),
    totalFedVnd: (pet.totalFedVnd || 0) + safeAmt,
    streakDays: nextStreak,
    feedHistory: [logEntry, ...(pet.feedHistory || [])].slice(0, 30),
    updatedAt: now.toISOString(),
  };
}
