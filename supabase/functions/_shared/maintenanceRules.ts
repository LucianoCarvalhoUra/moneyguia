export interface DashboardMaintenanceCandidate {
  id: string;
  isRecurring: boolean;
  nextMaintenanceDate: string | null;
  notifyDaysBefore: number;
  showOnDashboard: boolean;
}

function utcDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDaysToIsoDate(value: string, days: number): string {
  const date = utcDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function addMonthsToIsoDate(value: string, months: number): string {
  const [year, month, day] = value.split('-').map(Number);
  const monthStart = new Date(Date.UTC(year, month - 1 + months, 1));
  const targetYear = monthStart.getUTCFullYear();
  const targetMonth = monthStart.getUTCMonth();
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function calculateMaintenanceTotal(parts: number, products: number, services: number): number {
  if ([parts, products, services].some((value) => !Number.isFinite(value) || value < 0)) {
    throw new RangeError('Maintenance costs must be finite, non-negative amounts');
  }
  return Math.round((parts + products + services + Number.EPSILON) * 100) / 100;
}

export function isMaintenanceEmailDue(nextDate: string, daysBefore: number, today: string): boolean {
  return addDaysToIsoDate(nextDate, -Math.max(0, daysBefore)) <= today;
}

export function getUpcomingDashboardMaintenances<T extends DashboardMaintenanceCandidate>(
  maintenances: T[],
  today: string,
): T[] {
  return maintenances
    .filter((item) => item.showOnDashboard && (item.isRecurring || item.nextMaintenanceDate !== null))
    .filter((item) => item.nextMaintenanceDate !== null)
    .filter((item) => item.nextMaintenanceDate! <= addDaysToIsoDate(today, Math.max(item.notifyDaysBefore, 15)))
    .sort((a, b) => (a.nextMaintenanceDate || '').localeCompare(b.nextMaintenanceDate || ''));
}

export function getVisibleDashboardMaintenances<T extends { id: string }>(
  upcoming: T[],
  dismissedIds: string[],
): T[] {
  const dismissed = new Set(dismissedIds);
  return upcoming.filter((item) => !dismissed.has(item.id));
}

export async function sendThenMarkNotified(
  sendEmail: () => Promise<void>,
  markNotified: () => Promise<void>,
): Promise<void> {
  await sendEmail();
  await markNotified();
}
