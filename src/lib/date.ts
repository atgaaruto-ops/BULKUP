export const APP_TIMEZONE = "Asia/Kolkata";

const kolkataDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const kolkataHourFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: APP_TIMEZONE,
  hour: "2-digit",
  hour12: false,
});

/**
 * Returns a YYYY-MM-DD dateKey evaluated strictly in Asia/Kolkata (IST).
 */
export function getKolkataDateKey(date: Date = new Date()): string {
  const parts = kolkataDateFormatter.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getKolkataHour(date: Date = new Date()): number {
  const raw = kolkataHourFormatter.format(date);
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) return 9;
  return parsed === 24 ? 0 : parsed;
}

export function parseDateKeyToUtcNoon(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function offsetKolkataDateKey(baseDateKey: string, offsetDays: number): string {
  const date = parseDateKeyToUtcNoon(baseDateKey);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return getKolkataDateKey(date);
}

export function getKolkataDateRangeKeys(endDateKey: string, days: number): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    keys.push(offsetKolkataDateKey(endDateKey, -i));
  }
  return keys;
}

export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

export function formatKolkataDisplayDate(dateKey: string): string {
  const date = parseDateKeyToUtcNoon(dateKey);
  return date.toLocaleDateString("en-IN", {
    timeZone: APP_TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatKolkataCompactDate(dateKey: string): string {
  const date = parseDateKeyToUtcNoon(dateKey);
  return date.toLocaleDateString("en-IN", {
    timeZone: APP_TIMEZONE,
    month: "short",
    day: "numeric",
  });
}
