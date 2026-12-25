import { Account, DebtOrLoan, LocalReminderConfig, SavingsPetState } from '../types';
import { cancelNativeReminder, requestReminderPermission, scheduleNativeReminder } from './bankCaptureBridge';

const DAILY_REMINDER_ID = 1001;
const CREDIT_BASE_ID = 2000;
const INSTALLMENT_BASE_ID = 3000;
const PET_FEED_REMINDER_ID = 4001;
const MAX_SLOT_COUNT = 20;

export const DEFAULT_REMINDER_CONFIG: LocalReminderConfig = {
  dailyEnabled: false,
  dailyTime: '21:00',
  creditDueEnabled: true,
  installmentDueEnabled: true,
};

function nextDailyTriggerMillis(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '21:00');
  const hour = match ? Math.min(23, Math.max(0, Number(match[1]))) : 21;
  const minute = match ? Math.min(59, Math.max(0, Number(match[2]))) : 0;
  const target = new Date();
  target.setHours(hour, minute, 0, 0);
  if (target.getTime() <= Date.now() + 30_000) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

function nextMonthlyTriggerMillis(dayOfMonth: number, hour = 9, minute = 0): number {
  const d = Math.min(28, Math.max(1, Math.floor(dayOfMonth)));
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), d, hour, minute, 0, 0);
  if (target.getTime() <= Date.now() + 30_000) {
    target.setMonth(target.getMonth() + 1);
  }
  return target.getTime();
}

export async function syncAllReminders(
  config: LocalReminderConfig,
  accounts: Account[],
  debts: DebtOrLoan[],
  pet?: SavingsPetState
): Promise<{ scheduledCount: number; permissionGranted: boolean }> {
  const anyEnabled = config.dailyEnabled || config.creditDueEnabled || config.installmentDueEnabled || Boolean(pet?.reminderEnabled);
  let permissionGranted = true;
  if (anyEnabled) {
    permissionGranted = await requestReminderPermission();
  }

  let scheduledCount = 0;

  // 1. Daily logging reminder
  if (config.dailyEnabled) {
    const ok = await scheduleNativeReminder({
      id: DAILY_REMINDER_ID,
      title: 'Ghi chép thu chi hôm nay',
      body: 'Dành 30 giây kiểm tra lại các khoản thu chi và biến động ngân hàng trong ngày nhé!',
      triggerAtMillis: nextDailyTriggerMillis(config.dailyTime),
      repeatDaily: true,
    });
    if (ok) scheduledCount++;
  } else {
    await cancelNativeReminder(DAILY_REMINDER_ID);
  }

  // Clear previous credit & installment slots cleanly
  for (let i = 0; i < MAX_SLOT_COUNT; i++) {
    await cancelNativeReminder(CREDIT_BASE_ID + i);
    await cancelNativeReminder(INSTALLMENT_BASE_ID + i);
  }

  // 2. Credit card statement & payment due reminders
  if (config.creditDueEnabled) {
    const cards = accounts.filter(a => !a.deletedAt && a.type === 'credit' && (a.paymentDueDay || a.statementDay));
    let slot = 0;
    for (const card of cards) {
      if (slot >= MAX_SLOT_COUNT) break;
      const day = card.paymentDueDay || card.statementDay || 15;
      const label = card.paymentDueDay ? 'đến hạn thanh toán' : 'chốt sao kê';
      const ok = await scheduleNativeReminder({
        id: CREDIT_BASE_ID + slot,
        title: `Thẻ ${card.name} sắp ${label}`,
        body: `Ngày ${day} hàng tháng là ngày ${label} thẻ tín dụng ${card.name}.`,
        triggerAtMillis: nextMonthlyTriggerMillis(Math.max(1, day - 2), 9, 0),
        repeatDaily: false,
      });
      if (ok) scheduledCount++;
      slot++;
    }
  }

  // 3. Active installment payment reminders
  if (config.installmentDueEnabled) {
    const installments = debts.filter(
      d => d.status === 'active' && d.remainingAmount > 0 && (d.debtCategory === 'installment' || d.isInstallment) && d.monthlyPaymentDay
    );
    let slot = 0;
    for (const inst of installments) {
      if (slot >= MAX_SLOT_COUNT) break;
      const payDay = inst.monthlyPaymentDay || 15;
      const amt = inst.monthlyInstallmentAmount
        ? ` (${new Intl.NumberFormat('vi-VN').format(inst.monthlyInstallmentAmount)}₫)`
        : '';
      const ok = await scheduleNativeReminder({
        id: INSTALLMENT_BASE_ID + slot,
        title: `Kỳ trả góp ${inst.itemName || inst.person}`,
        body: `Đến ngày đóng trả góp hàng tháng${amt} vào ngày ${payDay}.`,
        triggerAtMillis: nextMonthlyTriggerMillis(Math.max(1, payDay - 1), 9, 0),
        repeatDaily: false,
      });
      if (ok) scheduledCount++;
      slot++;
    }
  }

  // 4. Daily savings spirit pet feeding reminder
  if (pet?.reminderEnabled) {
    const minStr = new Intl.NumberFormat('vi-VN').format(Math.max(1_000, pet.dailyMinFeedVnd || 20_000));
    const ok = await scheduleNativeReminder({
      id: PET_FEED_REMINDER_ID,
      title: `🐾 ${pet.name || 'Mochi'} đang chờ ăn tiết kiệm!`,
      body: `Nạp tối thiểu ${minStr}₫ vào hũ tiết kiệm hôm nay để ${pet.name || 'Mochi'} không bị đói và mau lớn nhé!`,
      triggerAtMillis: nextDailyTriggerMillis(pet.reminderTime || '20:30'),
      repeatDaily: true,
    });
    if (ok) scheduledCount++;
  } else {
    await cancelNativeReminder(PET_FEED_REMINDER_ID);
  }

  return { scheduledCount, permissionGranted };
}
