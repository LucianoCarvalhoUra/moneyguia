import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import {
  getMaintenanceErrorMessage,
  getUpcomingDashboardMaintenances,
} from '../../supabase/functions/_shared/maintenanceRules';
import {
  mapMaintenanceFromRow,
  mapMaintenanceInputToPayload,
  mapMaintenanceToInsert,
  mapMaintenanceToUpdate,
  type Maintenance,
  type MaintenanceInput,
  type MaintenanceVehicle,
} from '@/types/maintenance';

interface MaintenanceContextValue {
  maintenances: Maintenance[];
  vehicles: MaintenanceVehicle[];
  isLoading: boolean;
  isVehiclesLoading: boolean;
  totalMaintenanceCost: number;
  upcomingDashboardMaintenances: Maintenance[];
  fetchMaintenances: () => Promise<void>;
  fetchVehicles: () => Promise<void>;
  addVehicle: (name: string, plate: string | null) => Promise<MaintenanceVehicle>;
  updateVehicle: (id: string, name: string, plate: string | null) => Promise<MaintenanceVehicle>;
  removeVehicle: (id: string) => Promise<void>;
  addMaintenance: (input: MaintenanceInput) => Promise<Maintenance>;
  updateMaintenance: (id: string, input: Partial<MaintenanceInput>) => Promise<void>;
  removeMaintenance: (id: string) => Promise<void>;
  renewMaintenance: (previousId: string, input: MaintenanceInput) => Promise<Maintenance>;
}

const MaintenanceContext = createContext<MaintenanceContextValue | undefined>(undefined);

export function MaintenanceProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [maintenances, setMaintenances] = useState<Maintenance[]>([]);
  const [vehicles, setVehicles] = useState<MaintenanceVehicle[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isVehiclesLoading, setIsVehiclesLoading] = useState(false);
  const vehicleFetchGeneration = useRef(0);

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

  const fetchVehicles = useCallback(async () => {
    const requestGeneration = ++vehicleFetchGeneration.current;
    if (!user?.id || !isAuthenticated) {
      setVehicles([]);
      setIsVehiclesLoading(false);
      return;
    }

    setIsVehiclesLoading(true);
    try {
      const { data, error } = await supabase
        .from('maintenance_vehicles')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });
      if (error) throw error;
      if (requestGeneration === vehicleFetchGeneration.current) {
        setVehicles((data || []).map((vehicle) => ({
          id: vehicle.id,
          userId: vehicle.user_id,
          name: vehicle.name,
          plate: vehicle.plate,
          createdAt: vehicle.created_at,
        })));
      }
    } finally {
      if (requestGeneration === vehicleFetchGeneration.current) setIsVehiclesLoading(false);
    }
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    fetchMaintenances().catch((error: Error) => {
      console.error('[MaintenanceContext] Erro ao carregar manutenções:', error);
      toast.error(`Erro ao carregar manutenções: ${getMaintenanceErrorMessage(error)}`);
    });
    fetchVehicles().catch((error: Error) => {
      console.error('[MaintenanceContext] Erro ao carregar veículos:', error);
      toast.error(`Erro ao carregar veículos: ${getMaintenanceErrorMessage(error)}`);
    });
  }, [fetchMaintenances, fetchVehicles]);

  const addVehicle = useCallback(async (name: string, plate: string | null) => {
    if (!user?.id) throw new Error('Usuário não autenticado.');
    const { data, error } = await supabase
      .from('maintenance_vehicles')
      .insert({ user_id: user.id, name: name.trim(), plate: plate?.trim() || null })
      .select('*')
      .single();
    if (error) throw error;
    const created: MaintenanceVehicle = {
      id: data.id,
      userId: data.user_id,
      name: data.name,
      plate: data.plate,
      createdAt: data.created_at,
    };
    setVehicles((current) => [...current, created]);
    return created;
  }, [user?.id]);

  const updateVehicle = useCallback(async (id: string, name: string, plate: string | null) => {
    const { data, error } = await supabase
      .from('maintenance_vehicles')
      .update({ name: name.trim(), plate: plate?.trim() || null })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;
    const updated: MaintenanceVehicle = {
      id: data.id,
      userId: data.user_id,
      name: data.name,
      plate: data.plate,
      createdAt: data.created_at,
    };
    setVehicles((current) => current.map((vehicle) => (vehicle.id === id ? updated : vehicle)));
    return updated;
  }, []);

  const removeVehicle = useCallback(async (id: string) => {
    const { error } = await supabase.from('maintenance_vehicles').delete().eq('id', id);
    if (error) throw error;
    setVehicles((current) => current.filter((vehicle) => vehicle.id !== id));
    setMaintenances((current) => current.map((maintenance) =>
      maintenance.vehicleId === id ? { ...maintenance, vehicleId: null } : maintenance
    ));
  }, []);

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
      p_new_maintenance: mapMaintenanceInputToPayload(input),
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
      vehicles,
      isLoading,
      isVehiclesLoading,
      totalMaintenanceCost,
      upcomingDashboardMaintenances: dashboardAlerts,
      fetchMaintenances,
      fetchVehicles,
      addVehicle,
      updateVehicle,
      removeVehicle,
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
