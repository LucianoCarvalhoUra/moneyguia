import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { getUpcomingDashboardMaintenances } from '../../supabase/functions/_shared/maintenanceRules';
import {
  mapMaintenanceFromRow,
  mapMaintenanceToInsert,
  mapMaintenanceToUpdate,
  type Maintenance,
  type MaintenanceInput,
} from '@/types/maintenance';

interface MaintenanceContextValue {
  maintenances: Maintenance[];
  isLoading: boolean;
  totalMaintenanceCost: number;
  upcomingDashboardMaintenances: Maintenance[];
  fetchMaintenances: () => Promise<void>;
  addMaintenance: (input: MaintenanceInput) => Promise<Maintenance>;
  updateMaintenance: (id: string, input: Partial<MaintenanceInput>) => Promise<void>;
  removeMaintenance: (id: string) => Promise<void>;
  renewMaintenance: (previousId: string, input: MaintenanceInput) => Promise<Maintenance>;
}

const MaintenanceContext = createContext<MaintenanceContextValue | undefined>(undefined);

export function MaintenanceProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [maintenances, setMaintenances] = useState<Maintenance[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchMaintenances = useCallback(async () => {
    if (!user?.id || !isAuthenticated) {
      setMaintenances([]);
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('maintenances')
        .select('*')
        .eq('user_id', user.id)
        .order('maintenance_date', { ascending: false });
      if (error) throw error;
      setMaintenances((data || []).map(mapMaintenanceFromRow));
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    fetchMaintenances().catch((error: Error) => {
      console.error('[MaintenanceContext] Erro ao carregar manutenções:', error);
      toast.error(`Erro ao carregar manutenções: ${error.message}`);
    });
  }, [fetchMaintenances]);

  const addMaintenance = useCallback(async (input: MaintenanceInput) => {
    if (!user?.id) throw new Error('Usuário não autenticado.');
    const { data, error } = await supabase
      .from('maintenances')
      .insert(mapMaintenanceToInsert(input, user.id))
      .select('*')
      .single();
    if (error) throw error;
    const created = mapMaintenanceFromRow(data);
    setMaintenances((current) => [created, ...current]);
    return created;
  }, [user?.id]);

  const updateMaintenance = useCallback(async (id: string, input: Partial<MaintenanceInput>) => {
    const { data, error } = await supabase
      .from('maintenances')
      .update(mapMaintenanceToUpdate(input))
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;
    const updated = mapMaintenanceFromRow(data);
    setMaintenances((current) => current.map((item) => item.id === id ? updated : item));
  }, []);

  const removeMaintenance = useCallback(async (id: string) => {
    const { error } = await supabase.from('maintenances').delete().eq('id', id);
    if (error) throw error;
    setMaintenances((current) => current.filter((item) => item.id !== id));
  }, []);

  const renewMaintenance = useCallback(async (previousId: string, input: MaintenanceInput) => {
    const { data, error } = await supabase.rpc('renew_maintenance', {
      p_previous_id: previousId,
      p_new_maintenance: {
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
      },
    });
    if (error) throw error;
    const created = mapMaintenanceFromRow(data);
    setMaintenances((current) => [
      created,
      ...current.map((item) => item.id === previousId
        ? {
            ...item,
            isRecurring: false,
            nextMaintenanceDate: null,
            notifyNext: false,
            showOnDashboard: false,
          }
        : item),
    ]);
    return created;
  }, []);

  const today = format(new Date(), 'yyyy-MM-dd');
  const dashboardAlerts = useMemo(
    () => getUpcomingDashboardMaintenances(maintenances, today),
    [maintenances, today],
  );

  const totalMaintenanceCost = useMemo(
    () => maintenances.reduce((total, item) => total + item.totalCost, 0),
    [maintenances],
  );

  return (
    <MaintenanceContext.Provider value={{
      maintenances,
      isLoading,
      totalMaintenanceCost,
      upcomingDashboardMaintenances: dashboardAlerts,
      fetchMaintenances,
      addMaintenance,
      updateMaintenance,
      removeMaintenance,
      renewMaintenance,
    }}>
      {children}
    </MaintenanceContext.Provider>
  );
}

export function useMaintenance() {
  const context = useContext(MaintenanceContext);
  if (!context) throw new Error('useMaintenance must be used within a MaintenanceProvider');
  return context;
}
