import type { Database } from '@/integrations/supabase/types';

export type MaintenanceCategory = 'vehicle' | 'residential' | 'other';
export type MaintenanceType = 'preventive' | 'corrective' | 'inspection' | 'upgrade';

export interface MaintenanceCostItem {
  id: string;
  description: string;
  partsCost: number;
  productsCost: number;
  servicesCost: number;
}

export interface Maintenance {
  id: string;
  userId: string;
  category: MaintenanceCategory;
  maintenanceType: MaintenanceType;
  title: string;
  reason: string;
  maintenanceDate: string;
  costItems: MaintenanceCostItem[];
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

function parseMaintenanceCostItems(value: unknown): MaintenanceCostItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const raw = item as Record<string, unknown>;
    const description = typeof raw.description === 'string' ? raw.description.trim() : '';
    if (!description) return [];
    const partsCost = Number(raw.parts_cost);
    const productsCost = Number(raw.products_cost);
    const servicesCost = Number(raw.services_cost);
    if (![partsCost, productsCost, servicesCost].every((cost) => Number.isFinite(cost) && cost >= 0)) return [];
    return [{
      id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
      description,
      partsCost,
      productsCost,
      servicesCost,
    }];
  });
}

export function mapMaintenanceFromRow(row: MaintenanceRow): Maintenance {
  return {
    id: row.id,
    userId: row.user_id,
    category: row.category,
    maintenanceType: row.maintenance_type,
    title: row.title,
    reason: row.reason,
    maintenanceDate: row.maintenance_date,
    costItems: parseMaintenanceCostItems(row.cost_items),
    partsCost: Number(row.parts_cost),
    productsCost: Number(row.products_cost),
    servicesCost: Number(row.services_cost),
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

export function mapMaintenanceToInsert(input: MaintenanceInput, userId: string): MaintenanceInsert {
  return {
    user_id: userId,
    category: input.category,
    maintenance_type: input.maintenanceType,
    title: input.title,
    reason: input.reason,
    maintenance_date: input.maintenanceDate,
    cost_items: input.costItems.map((item) => ({
      id: item.id,
      description: item.description,
      parts_cost: item.partsCost,
      products_cost: item.productsCost,
      services_cost: item.servicesCost,
    })),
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

export function mapMaintenanceToUpdate(input: Partial<MaintenanceInput>): MaintenanceUpdate {
  const update: MaintenanceUpdate = {};
  if (input.category !== undefined) update.category = input.category;
  if (input.maintenanceType !== undefined) update.maintenance_type = input.maintenanceType;
  if (input.title !== undefined) update.title = input.title;
  if (input.reason !== undefined) update.reason = input.reason;
  if (input.maintenanceDate !== undefined) update.maintenance_date = input.maintenanceDate;
  if (input.costItems !== undefined) update.cost_items = input.costItems.map((item) => ({
    id: item.id,
    description: item.description,
    parts_cost: item.partsCost,
    products_cost: item.productsCost,
    services_cost: item.servicesCost,
  }));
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
