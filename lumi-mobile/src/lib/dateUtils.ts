function parseDateKeyParts(dateKey: string): [number, number, number] | null {
  if (typeof dateKey !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const check = new Date(y, mo - 1, d);
  if (
    check.getFullYear() !== y ||
    check.getMonth() !== mo - 1 ||
    check.getDate() !== d
  ) {
    return null;
  }
  return [y, mo, d];
}

export function isValidDateKey(dateKey: string): boolean {
  return parseDateKeyParts(dateKey) !== null;
}

export function formatDateKey(date: Date = new Date()): string {
  const safe = date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date();
  const y = safe.getFullYear();
  const m = String(safe.getMonth() + 1).padStart(2, '0');
  const d = String(safe.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return formatDateKey(new Date());
  const [y, m, d] = parts;
  const safeDelta = Number.isFinite(deltaDays) ? Math.trunc(deltaDays) : 0;
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + safeDelta);
  return formatDateKey(dt);
}

export function formatTime(iso: string): string {
  if (!iso || typeof iso !== 'string') return '--:--';
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return '--:--';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatReadableDate(dateKey: string): string {
  if (!isValidDateKey(dateKey)) return '--/--';
  const todayKey = formatDateKey(new Date());
  if (dateKey === todayKey) return 'Hôm nay';

  const yKey = shiftDateKey(todayKey, -1);
  if (dateKey === yKey) return 'Hôm qua';

  const [, m, d] = dateKey.split('-');
  return `${d}/${m}`;
}

export function formatFullDate(dateKey: string): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return '--/--/----';
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const weekdays = [
    'Chủ nhật',
    'Thứ hai',
    'Thứ ba',
    'Thứ tư',
    'Thứ năm',
    'Thứ sáu',
    'Thứ bảy',
  ];
  return `${weekdays[dt.getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

export function getShortWeekday(dateKey: string): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return '--';
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return days[dt.getDay()];
}

export function getDayNumber(dateKey: string): number {
  const parts = parseDateKeyParts(dateKey);
  return parts ? parts[2] : 0;
}
