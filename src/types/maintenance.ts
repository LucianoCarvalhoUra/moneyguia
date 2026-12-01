import type { Database } from '@/integrations/supabase/types';
import {
  calculateMaintenanceItemTotal,
  convertLegacyMaintenanceItems,
  type MaintenanceItem as MaintenanceItemShape,
  type MaintenanceItemType,
} from '../../supabase/functions/_shared/maintenanceRules.ts';

export type MaintenanceCategory = 'vehicle' | 'residential' | 'other';
export type MaintenanceType = 'preventive' | 'corrective' | 'inspection' | 'upgrade';
export type { MaintenanceItemType };

export type MaintenanceItem = MaintenanceItemShape;

export interface MaintenanceVehicle {
  id: string;
  userId: string;
  name: string;
  plate: string | null;
  createdAt: string;
}

export interface Maintenance {
  id: string;
  userId: string;
  category: MaintenanceCategory;
  maintenanceType: MaintenanceType;
  title: string;
  reason: string;
  maintenanceDate: string;
  vehicleId: string | null;
  items: MaintenanceItem[];
  partsCost: number;
  productsCost: number;
  servicesCost: number;
  totalCost: number;
  hasWarranty: boolean;
  warrantyMonths: number | null;
  warrantyUntil: string | null;
  providerName: string | null;
  companyName: string | null;
  providerContact: string | null;
  isRecurring: boolean;
  recurrenceIntervalDays: number | null;
  nextMaintenanceDate: string | null;
  notifyNext: boolean;
  notifyDaysBefore: number;
  showOnDashboard: boolean;
  emailNotifiedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type MaintenanceRow = Database['public']['Tables']['maintenances']['Row'];
export type MaintenanceInsert = Database['public']['Tables']['maintenances']['Insert'];
export type MaintenanceUpdate = Database['public']['Tables']['maintenances']['Update'];
export type MaintenanceInput = Omit<Maintenance, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'emailNotifiedAt'>;

function parseMaintenanceItems(value: unknown): MaintenanceItem[] {
  if (!Array.isArray(value) || value.length === 0) return [];
  const parsed = value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const raw = item as Record<string, unknown>;
    const description = typeof raw.description === 'string' ? raw.description.trim() : '';
    const type = raw.item_type;
    const quantity = Number(raw.quantity);
    const unitPrice = Number(raw.unit_price);
    if (
      !description ||
      (type !== 'parts' && type !== 'products' && type !== 'services') ||
      !Number.isFinite(quantity) ||
      !Number.isFinite(unitPrice)
    ) return [];
    try {
      return [{
        id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
        description,
        type: type as MaintenanceItemType,
        quantity,
        unitPrice,
        totalPrice: calculateMaintenanceItemTotal(quantity, unitPrice),
      }];
    } catch {
      return [];
    }
  });
  return parsed.length === value.length ? parsed : [];
}

function mapMaintenanceItemsToDatabase(items: MaintenanceItem[]) {
  return items.map((item) => ({
    id: item.id,
    description: item.description,
    item_type: item.type,
    quantity: item.quantity,
    unit_price: item.unitPrice,
    total_price: calculateMaintenanceItemTotal(item.quantity, item.unitPrice),
  }));
}

function mapMaintenanceItemsToLegacyDatabase(items: MaintenanceItem[]) {
  return items.map((item) => {
    const total = calculateMaintenanceItemTotal(item.quantity, item.unitPrice);
    return {
      id: item.id,
      description: item.description,
      parts_cost: item.type === 'parts' ? total : 0,
      products_cost: item.type === 'products' ? total : 0,
      services_cost: item.type === 'services' ? total : 0,
    };
  });
}

export function mapMaintenanceFromRow(row: MaintenanceRow): Maintenance {
  const partsCost = Number(row.parts_cost);
  const productsCost = Number(row.products_cost);
  const servicesCost = Number(row.services_cost);
  const parsedItems = parseMaintenanceItems(row.items);
  const items = parsedItems.length > 0
    ? parsedItems
    : convertLegacyMaintenanceItems(row.cost_items, { partsCost, productsCost, servicesCost });

  return {
    id: row.id,
    userId: row.user_id,
    category: row.category,
    maintenanceType: row.maintenance_type,
    title: row.title,
    reason: row.reason,
    maintenanceDate: row.maintenance_date,
    vehicleId: row.vehicle_id,
    items,
    partsCost,
    productsCost,
    servicesCost,
    totalCost: Number(row.total_cost),
    hasWarranty: row.has_warranty,
    warrantyMonths: row.warranty_months,
    warrantyUntil: row.warranty_until,
    providerName: row.provider_name,
    companyName: row.company_name,
    providerContact: row.provider_contact,
    isRecurring: row.is_recurring,
    recurrenceIntervalDays: row.recurrence_interval_days,
    nextMaintenanceDate: row.next_maintenance_date,
    notifyNext: row.notify_next,
    notifyDaysBefore: row.notify_days_before,
    showOnDashboard: row.show_on_dashboard,
    emailNotifiedAt: row.email_notified_at,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapMaintenanceInputToPayload(input: MaintenanceInput): Omit<MaintenanceInsert, 'user_id'> {
  return {
    category: input.category,
    maintenance_type: input.maintenanceType,
    title: input.title,
    reason: input.reason,
    maintenance_date: input.maintenanceDate,
    vehicle_id: input.category === 'vehicle' ? input.vehicleId : null,
    items: mapMaintenanceItemsToDatabase(input.items) as MaintenanceInsert['items'],
    cost_items: mapMaintenanceItemsToLegacyDatabase(input.items) as MaintenanceInsert['cost_items'],
    parts_cost: input.partsCost,
    products_cost: input.productsCost,
    services_cost: input.servicesCost,
    has_warranty: input.hasWarranty,
    warranty_months: input.warrantyMonths,
    warranty_until: input.warrantyUntil,
    provider_name: input.providerName,
    company_name: input.companyName,
    provider_contact: input.providerContact,
    is_recurring: input.isRecurring,
    recurrence_interval_days: input.recurrenceIntervalDays,
    next_maintenance_date: input.nextMaintenanceDate,
    notify_next: input.notifyNext,
    notify_days_before: input.notifyDaysBefore,
    show_on_dashboard: input.showOnDashboard,
    notes: input.notes,
  };
}

export function mapMaintenanceToInsert(input: MaintenanceInput, userId: string): MaintenanceInsert {
  return {
    ...mapMaintenanceInputToPayload(input),
    user_id: userId,
  };
}

export function mapMaintenanceToUpdate(input: Partial<MaintenanceInput>): MaintenanceUpdate {
  const update: MaintenanceUpdate = {};
  if (input.category !== undefined) update.category = input.category;
  if (input.maintenanceType !== undefined) update.maintenance_type = input.maintenanceType;
  if (input.title !== undefined) update.title = input.title;
  if (input.reason !== undefined) update.reason = input.reason;
  if (input.maintenanceDate !== undefined) update.maintenance_date = input.maintenanceDate;
  if (input.category !== undefined && input.category !== 'vehicle') update.vehicle_id = null;
  else if (input.vehicleId !== undefined) update.vehicle_id = input.vehicleId;
  if (input.items !== undefined) {
    update.items = mapMaintenanceItemsToDatabase(input.items) as MaintenanceUpdate['items'];
    update.cost_items = mapMaintenanceItemsToLegacyDatabase(input.items) as MaintenanceUpdate['cost_items'];
    if (input.items.length === 0) {
      update.parts_cost = input.partsCost ?? 0;
      update.products_cost = input.productsCost ?? 0;
      update.services_cost = input.servicesCost ?? 0;
      update.total_cost = input.totalCost ?? 0;
    }
  }
  if (input.partsCost !== undefined) update.parts_cost = input.partsCost;
  if (input.productsCost !== undefined) update.products_cost = input.productsCost;
  if (input.servicesCost !== undefined) update.services_cost = input.servicesCost;
  if (input.totalCost !== undefined) update.total_cost = input.totalCost;
  if (input.hasWarranty !== undefined) update.has_warranty = input.hasWarranty;
  if (input.warrantyMonths !== undefined) update.warranty_months = input.warrantyMonths;
  if (input.warrantyUntil !== undefined) update.warranty_until = input.warrantyUntil;
  if (input.providerName !== undefined) update.provider_name = input.providerName;
  if (input.companyName !== undefined) update.company_name = input.companyName;
  if (input.providerContact !== undefined) update.provider_contact = input.providerContact;
  if (input.isRecurring !== undefined) update.is_recurring = input.isRecurring;
  if (input.recurrenceIntervalDays !== undefined) update.recurrence_interval_days = input.recurrenceIntervalDays;
  if (input.nextMaintenanceDate !== undefined) update.next_maintenance_date = input.nextMaintenanceDate;
  if (input.notifyNext !== undefined) update.notify_next = input.notifyNext;
  if (input.notifyDaysBefore !== undefined) update.notify_days_before = input.notifyDaysBefore;
  if (input.showOnDashboard !== undefined) update.show_on_dashboard = input.showOnDashboard;
  if (input.notes !== undefined) update.notes = input.notes;
  return update;
}
