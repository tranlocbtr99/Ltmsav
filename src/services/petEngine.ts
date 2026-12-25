import { Account, SavingsGoal, SavingsPetState } from '../types';

export type PetStageId = 'egg' | 'baby' | 'teen' | 'adult' | 'legend';
export type PetMood = 'ecstatic' | 'happy' | 'hungry' | 'starving' | 'sleeping';

export interface PetStageDef {
  id: PetStageId;
  level: number;
  title: string;
  minSavingsVnd: number;
  tagline: string;
}

export const PET_STAGES: PetStageDef[] = [
  { id: 'egg', level: 1, title: 'Linh Noãn Thủy Mặc', minSavingsVnd: 0, tagline: 'Ủ ấm linh khí tiết kiệm để phá kén' },
  { id: 'baby', level: 2, title: 'Tiểu Linh Thú', minSavingsVnd: 500_000, tagline: 'Bé linh thú ngọc bích lớn lên từng ngày' },
  { id: 'teen', level: 3, title: 'Linh Thú Thanh Vân', minSavingsVnd: 2_000_000, tagline: 'Đeo ngọc bội chu sa, vân khí lượn quanh' },
  { id: 'adult', level: 4, title: 'Kim Linh Ngọc Thú', minSavingsVnd: 10_000_000, tagline: 'Đội kim quan phỉ thúy, dải lụa tiên bay' },
  { id: 'legend', level: 5, title: 'Thần Thú Thái Hòa', minSavingsVnd: 50_000_000, tagline: 'Cửu vĩ / Cánh ngọc thủy mặc, chiêu tài thịnh vượng' },
];

export const DEFAULT_SAVINGS_PET: SavingsPetState = {
  name: 'Mochi',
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
  const safeTotal = Math.max(0, Math.round(totalSavingsVnd || 0));
  let stageIndex = 0;
  for (let i = PET_STAGES.length - 1; i >= 0; i--) {
    if (safeTotal >= PET_STAGES[i].minSavingsVnd) {
      stageIndex = i;
      break;
    }
  }
  const stage = PET_STAGES[stageIndex];
  const nextStage = stageIndex < PET_STAGES.length - 1 ? PET_STAGES[stageIndex + 1] : null;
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

  // Fullness computation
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
    speech = `Cảm ơn bạn nha! ${pet.name} sắp tiến hóa rồi ✨`;
  } else if (metDailyMin) {
    if (hour >= 23 || hour < 5) {
      mood = 'sleeping';
      moodLabel = 'Ngủ ngon · Đã ăn đủ';
      speech = 'Zzz... No rồi, chúc bạn ngủ ngon nha!';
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
        ? `Cố chút nữa! Cho ${pet.name} thêm ${fmt(remainingTodayVnd)} để đủ bữa hôm nay nha.`
        : `Hôm nay chưa ăn nè! Nạp tối thiểu ${fmt(dailyMin)} cho ${pet.name} nha 🍪`;
  }

  return {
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
