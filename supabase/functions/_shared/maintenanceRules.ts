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

export interface MaintenanceCostItemInput {
  id: string;
  description: string;
  partsCost: number;
  productsCost: number;
  servicesCost: number;
}

export interface MaintenanceCostSummary {
  partsCost: number;
  productsCost: number;
  servicesCost: number;
  totalCost: number;
}

export function removeEmptyMaintenanceCostItems(items: MaintenanceCostItemInput[]): MaintenanceCostItemInput[] {
  return items.filter((item) =>
    item.description.trim().length > 0 ||
    item.partsCost !== 0 ||
    item.productsCost !== 0 ||
    item.servicesCost !== 0
  );
}

export function validateMaintenanceCostItems(items: MaintenanceCostItemInput[]): void {
  for (const item of items) {
    if ([item.partsCost, item.productsCost, item.servicesCost].some((value) =>
      !Number.isFinite(value) || value < 0
    )) {
      throw new RangeError('Maintenance costs must be finite, non-negative amounts');
    }
    if (!item.description.trim()) {
      throw new RangeError('Cost item description is required');
    }
  }
}

export function summarizeMaintenanceCostItems(items: MaintenanceCostItemInput[]): MaintenanceCostSummary {
  const activeItems = removeEmptyMaintenanceCostItems(items);
  validateMaintenanceCostItems(activeItems);
  const partsCost = Math.round((activeItems.reduce((sum, item) => sum + item.partsCost, 0) + Number.EPSILON) * 100) / 100;
  const productsCost = Math.round((activeItems.reduce((sum, item) => sum + item.productsCost, 0) + Number.EPSILON) * 100) / 100;
  const servicesCost = Math.round((activeItems.reduce((sum, item) => sum + item.servicesCost, 0) + Number.EPSILON) * 100) / 100;
  return {
    partsCost,
    productsCost,
    servicesCost,
    totalCost: calculateMaintenanceTotal(partsCost, productsCost, servicesCost),
  };
}

export function createLegacyMaintenanceCostItem(
  partsCost: number,
  productsCost: number,
  servicesCost: number,
): MaintenanceCostItemInput[] {
  const summary = calculateMaintenanceTotal(partsCost, productsCost, servicesCost);
  if (summary === 0) return [];
  return [{
    id: 'legacy-maintenance-costs',
    description: 'Custos anteriores sem detalhamento',
    partsCost,
    productsCost,
    servicesCost,
  }];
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
