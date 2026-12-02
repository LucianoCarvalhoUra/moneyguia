import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { format, isBefore, startOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Wrench, ArrowRight, CheckCircle2, CalendarClock } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useMaintenance } from '@/contexts/MaintenanceContext';
import { cn } from '@/lib/utils';

const parseLocalDate = (raw: string) => {
  const [y, m, d] = raw.split('T')[0].split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export default function UpcomingMaintenances() {
  const navigate = useNavigate();
  const { maintenances, vehicles, upcomingDashboardMaintenances } = useMaintenance();

  const items = useMemo(() => {
    if (upcomingDashboardMaintenances.length > 0) {
      return [...upcomingDashboardMaintenances]
        .filter((m) => Boolean(m.nextMaintenanceDate))
        .sort((a, b) => String(a.nextMaintenanceDate).localeCompare(String(b.nextMaintenanceDate)))
        .slice(0, 5);
    }

    return maintenances
      .filter((m) => Boolean(m.nextMaintenanceDate))
      .sort((a, b) => String(a.nextMaintenanceDate).localeCompare(String(b.nextMaintenanceDate)))
      .slice(0, 5);
  }, [maintenances, upcomingDashboardMaintenances]);

  const today = startOfDay(new Date());

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <Wrench className="h-5 w-5 text-primary" />
            Próximas Manutenções
          </CardTitle>
          <CardDescription>Manutenções programadas próximas do vencimento</CardDescription>
        </div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/maintenances')} className="gap-1 text-xs">
          Ver todas <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Nenhuma manutenção programada próxima do vencimento.
          </div>
        ) : (
          <div className="divide-y">
            {items.map((item) => {
              const nextDate = parseLocalDate(item.nextMaintenanceDate!);
              const isOverdue = isBefore(startOfDay(nextDate), today);
              const vehicle = vehicles.find((v) => v.id === item.vehicleId);
              const title = (item as any).description || (item as any).title || (item as any).serviceType || 'Manutenção';

              return (
                <div
                  key={item.id}
                  onClick={() => navigate('/maintenances')}
                  className="flex cursor-pointer items-center justify-between gap-3 py-2.5 transition-colors hover:bg-muted/40 rounded-md px-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="truncate text-sm font-medium text-foreground">{title}</p>
                      {vehicle && (
                        <Badge variant="secondary" className="text-[11px] font-normal">
                          {vehicle.name}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarClock className="h-3 w-3" />
                      Prevista para {format(nextDate, "dd 'de' MMM, yyyy", { locale: ptBR })}
                    </p>
                  </div>
                  <Badge
                    variant={isOverdue ? 'destructive' : 'outline'}
                    className={cn(
                      !isOverdue && 'border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                    )}
                  >
                    {isOverdue ? 'Vencida' : 'Próxima'}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}