import { Platform } from 'react-native';
import type { WeekdayKey, WeeklyWorkoutPlan } from '../types';

export interface SideloadShieldStatus {
  refreshedIso: string;
  daysElapsed: number;
  daysRemaining: number;
  /** True only on Day 5+ (<= 2 days left) so Days 1-5 have ZERO Home screen clutter! */
  showWarningBadge: boolean;
  isUrgent: boolean;
  badgeText: string;
  detailText: string;
}

const DAY_MS = 86_400_000;
const SIDELOAD_CYCLE_DAYS = 7;

/** Pure deterministic 7-day Free Apple ID sideload certificate tracker. */
export function computeSideloadStatus(
  sideloadRefreshedAt?: string,
  nowMs = Date.now()
): SideloadShieldStatus {
  const parsed = sideloadRefreshedAt ? new Date(sideloadRefreshedAt).getTime() : NaN;
  const startMs = Number.isFinite(parsed) && parsed > 0 && parsed <= nowMs + DAY_MS ? parsed : nowMs;
  const elapsedExact = Math.max(0, (nowMs - startMs) / DAY_MS);
  const daysElapsed = Math.floor(elapsedExact);
  const daysRemaining = Math.max(0, Math.ceil(SIDELOAD_CYCLE_DAYS - elapsedExact));
  const showWarningBadge = daysRemaining <= 2;
  const isUrgent = daysRemaining <= 1;

  const badgeText =
    daysRemaining <= 0 ? 'GIA HẠN' : `${daysRemaining}D`;

  const detailText =
    daysRemaining <= 0
      ? 'Đã quá mốc 7 ngày — hãy cắm iloader / mở SideStore gia hạn ngay để tránh bị khóa mở app.'
      : daysRemaining <= 2
        ? `Còn ${daysRemaining} ngày trước hạn chứng chỉ Free 7 ngày — nên refresh sớm trên SideStore / iloader.`
        : `Chứng chỉ Free còn ${daysRemaining}/7 ngày an toàn.`;

  return {
    refreshedIso: new Date(startMs).toISOString(),
    daysElapsed,
    daysRemaining,
    showWarningBadge,
    isUrgent,
    badgeText,
    detailText,
  };
}

/** Safe parser for "HH:MM" reminder time strings (defaults cleanly to 17:30). */
export function parseReminderTime(hhmm?: string): { hour: number; minute: number } {
  if (!hhmm || typeof hhmm !== 'string') return { hour: 17, minute: 30 };
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(hhmm.trim());
  if (!m) return { hour: 17, minute: 30 };
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return { hour: 17, minute: 30 };
  }
  return { hour: h, minute: min };
}

let handlerConfigured = false;
let activeRestNotifId: string | null = null;

async function getNotificationsMod() {
  if (Platform.OS === 'web') return null;
  try {
    const Notifications = await import('expo-notifications');
    if (!handlerConfigured) {
      handlerConfigured = true;
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    }
    return Notifications;
  } catch {
    return null;
  }
}

export async function requestLocalNotificationPermission(): Promise<boolean> {
  const Notifications = await getNotificationsMod();
  if (!Notifications) return false;
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    const req = await Notifications.requestPermissionsAsync();
    return Boolean(req.granted);
  } catch {
    return false;
  }
}

/** Schedule one-shot lock-screen notification for active Gym Rest Timer (strictly local, zero APNs). */
export async function scheduleRestTimerNotification(
  seconds: number,
  exerciseName: string
): Promise<void> {
  await cancelRestTimerNotification();
  if (seconds < 5) return;
  const Notifications = await getNotificationsMod();
  if (!Notifications) return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    activeRestNotifId = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Hết giờ nghỉ — Vào hiệp tiếp theo!',
        body: exerciseName ? `${exerciseName} sẵn sàng rồi.` : 'Quay lại thanh đòn nhé.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(5, Math.round(seconds)),
      },
    });
  } catch {
    activeRestNotifId = null;
  }
}

export async function cancelRestTimerNotification(): Promise<void> {
  const id = activeRestNotifId;
  activeRestNotifId = null;
  if (!id) return;
  const Notifications = await getNotificationsMod();
  if (!Notifications) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // ignore
  }
}

/**
 * Sync standing local notifications (100% offline, zero aps-environment entitlement):
 * 1) Daily workout split reminder at workoutPlan.reminderTime
 * 2) Smart evening diary nudge at 21:30 (skipped if today's diary is already written)
 * 3) 6-day iloader / SideStore refresh alert
 */
export async function syncStandingLocalReminders(opts: {
  enabled: boolean;
  diaryReminderEnabled: boolean;
  hasDiaryToday: boolean;
  workoutPlan: WeeklyWorkoutPlan;
  sideloadRefreshedAt?: string;
  waterReminderEnabled?: boolean;
  hydrationRatioToday?: number;
}): Promise<void> {
  const Notifications = await getNotificationsMod();
  if (!Notifications) return;
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of all) {
      if (item.identifier !== activeRestNotifId) {
        await Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {});
      }
    }
    if (!opts.enabled) return;

    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;

    // 1. Daily Workout Reminder
    const { hour, minute } = parseReminderTime(opts.workoutPlan.reminderTime);
    const todayKey = String(new Date().getDay()) as WeekdayKey;
    const todaySplit = opts.workoutPlan.schedule[todayKey];
    const bodyText =
      todaySplit && todaySplit.type !== 'rest'
        ? `Hôm nay: ${todaySplit.label}. Mở Vault xem mức tạ gợi ý nhé!`
        : 'Kiểm tra lịch tập & dinh dưỡng hôm nay trong Vault.';

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Lịch tập Vault · ${opts.workoutPlan.reminderTime || '17:30'}`,
        body: bodyText,
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });

    // 2. Smart Evening Diary Nudge (21:30)
    if (opts.diaryReminderEnabled && !opts.hasDiaryToday) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Khép lại ngày hôm nay trong Sổ Vault',
          body: 'Dành 30 giây ghi lại 1 điểm nhấn & tâm trạng hôm nay nhé.',
          sound: false,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 21,
          minute: 30,
        },
      });
    }

    // 3. Smart Daytime Hydration Nudges (10:30, 14:00, 17:00, 19:30 — strictly before 21:00, silent when >=90%)
    if (opts.waterReminderEnabled && (opts.hydrationRatioToday ?? 0) < 0.9) {
      const slots = [
        { hour: 10, minute: 30, body: 'Nạp 1 ly 250ml nước lọc để giữ đầu óc tỉnh táo nhé!' },
        { hour: 14, minute: 0, body: 'Chiều rồi — uống thêm 250–500ml để giữ nhịp trao đổi chất.' },
        { hour: 17, minute: 0, body: 'Bù nước trước hoặc sau buổi tập để cơ hồi nhanh hơn.' },
        { hour: 19, minute: 30, body: 'Kiểm tra thanh nước Vault trước khi khép ngày (ngừng sau 21h để ngủ sâu).' },
      ];
      for (const s of slots) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Vault Hydration · Nhắc uống nước',
            body: s.body,
            sound: false,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: s.hour,
            minute: s.minute,
          },
        });
      }
    }

    // 4. 6-Day Sideload Expiry Shield (fires 24h before 7-day Free Apple ID limit)
    if (opts.sideloadRefreshedAt) {
      const startMs = new Date(opts.sideloadRefreshedAt).getTime();
      const alertAtMs = startMs + 6 * DAY_MS;
      const secUntil = Math.round((alertAtMs - Date.now()) / 1000);
      if (Number.isFinite(secUntil) && secUntil > 60) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Nhắc gia hạn chứng chỉ Vault (Còn 24h)',
            body: 'Mở SideStore hoặc cắm iloader refresh lại để không hết hạn 7 ngày nhé!',
            sound: true,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: secUntil,
          },
        });
      }
    }
  } catch {
    // non-fatal on simulators / restricted environments
  }
}
