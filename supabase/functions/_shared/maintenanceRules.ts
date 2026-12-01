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
  const total = parts + products + services;
  if (!Number.isFinite(total)) {
    throw new RangeError('Maintenance total must be a finite amount');
  }
  return Math.round((total + Number.EPSILON) * 100) / 100;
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

export type MaintenanceItemType = 'parts' | 'products' | 'services';

export interface MaintenanceItemInput {
  id: string;
  description: string;
  type: MaintenanceItemType;
  quantity: number;
  unitPrice: number;
}

export interface MaintenanceItem extends MaintenanceItemInput {
  totalPrice: number;
}

export function parseMaintenanceQuantity(value: string): number {
  const normalized = value.trim().replace(',', '.');
  if (!normalized) return 0;
  const quantity = Number(normalized);
  return Number.isFinite(quantity) ? quantity : Number.NaN;
}

export function removeEmptyMaintenanceCostItems(items: MaintenanceCostItemInput[]): MaintenanceCostItemInput[] {
  return items.filter((item) =>
    item.description.trim().length > 0 ||
    item.partsCost !== 0 ||
    item.productsCost !== 0 ||
    item.servicesCost !== 0
  );
}

export function calculateMaintenanceItemTotal(quantity: number, unitPrice: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new RangeError('Maintenance item quantity and unit price must be valid non-negative amounts');
  }
  const total = quantity * unitPrice;
  if (!Number.isFinite(total)) {
    throw new RangeError('Maintenance item subtotal must be a finite amount');
  }
  return Math.round((total + Number.EPSILON) * 100) / 100;
}

export function removeEmptyMaintenanceItems<T extends MaintenanceItemInput>(items: T[]): T[] {
  return items.filter((item) => item.description.trim().length > 0 || item.unitPrice !== 0);
}

export function validateMaintenanceItems(items: MaintenanceItemInput[]): void {
  for (const item of items) {
    if (!item.description.trim()) {
      throw new RangeError('Maintenance item description is required');
    }
    if (!['parts', 'products', 'services'].includes(item.type)) {
      throw new RangeError('Maintenance item type is invalid');
    }
    calculateMaintenanceItemTotal(item.quantity, item.unitPrice);
  }
}

export function summarizeMaintenanceItems(items: MaintenanceItemInput[]): MaintenanceCostSummary {
  const activeItems = removeEmptyMaintenanceItems(items);
  validateMaintenanceItems(activeItems);
  const summary = activeItems.reduce((totals, item) => {
    totals[`${item.type}Cost`] += calculateMaintenanceItemTotal(item.quantity, item.unitPrice);
    return totals;
  }, { partsCost: 0, productsCost: 0, servicesCost: 0 });
  const partsCost = Math.round((summary.partsCost + Number.EPSILON) * 100) / 100;
  const productsCost = Math.round((summary.productsCost + Number.EPSILON) * 100) / 100;
  const servicesCost = Math.round((summary.servicesCost + Number.EPSILON) * 100) / 100;
  return {
    partsCost,
    productsCost,
    servicesCost,
    totalCost: calculateMaintenanceTotal(partsCost, productsCost, servicesCost),
  };
}

export function convertLegacyMaintenanceItems(
  legacyItems: unknown,
  costs: Pick<MaintenanceCostSummary, 'partsCost' | 'productsCost' | 'servicesCost'>,
): MaintenanceItem[] {
  const converted: MaintenanceItem[] = [];
  if (Array.isArray(legacyItems)) {
    legacyItems.forEach((value, index) => {
      if (!value || typeof value !== 'object') return;
      const raw = value as Record<string, unknown>;
      const description = typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : 'Custos anteriores sem detalhamento';
      const baseId = typeof raw.id === 'string' && raw.id ? raw.id : `legacy-${index + 1}`;
      const legacyCosts: Array<[MaintenanceItemType, unknown]> = [
        ['parts', raw.parts_cost],
        ['products', raw.products_cost],
        ['services', raw.services_cost],
      ];
      for (const [type, rawCost] of legacyCosts) {
        const unitPrice = Number(rawCost);
        if (!Number.isFinite(unitPrice) || unitPrice <= 0) continue;
        const roundedPrice = Math.round((unitPrice + Number.EPSILON) * 100) / 100;
        converted.push({
          id: `${baseId}-${type}`,
          description,
          type,
          quantity: 1,
          unitPrice: roundedPrice,
          totalPrice: roundedPrice,
        });
      }
    });
  }

  if (converted.length > 0) return converted;
  const categories: Array<[MaintenanceItemType, number]> = [
    ['parts', costs.partsCost],
    ['products', costs.productsCost],
    ['services', costs.servicesCost],
  ];
  return categories.flatMap(([type, value]) => {
    const unitPrice = Number(value);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) return [];
    const roundedPrice = Math.round((unitPrice + Number.EPSILON) * 100) / 100;
    return [{
      id: `legacy-${type}`,
      description: 'Custos anteriores sem detalhamento',
      type,
      quantity: 1,
      unitPrice: roundedPrice,
      totalPrice: roundedPrice,
    }];
  });
}

export function getMaintenanceErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const { message } = error as { message?: unknown };
    if (typeof message === 'string' && message.trim()) return message;
  }
  return 'Erro inesperado ao salvar.';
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
