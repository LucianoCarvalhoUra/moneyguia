import { useMemo, useState } from 'react';
import { differenceInCalendarDays, format, parseISO, startOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { CalendarClock, Car, Home, Pencil, Plus, Search, ShieldCheck, Trash2, Wrench } from 'lucide-react';
import { useMaintenance } from '@/contexts/MaintenanceContext';
import type { Maintenance, MaintenanceCategory } from '@/types/maintenance';
import MaintenanceForm from '@/components/maintenance/MaintenanceForm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const categoryLabels: Record<MaintenanceCategory, string> = {
  vehicle: 'Veicular',
  residential: 'Residencial',
  other: 'Outros / Equipamentos',
};
const typeLabels = {
  preventive: 'Preventiva',
  corrective: 'Corretiva',
  inspection: 'Revisão / Vistoria',
  upgrade: 'Melhoria / Upgrade',
} as const;
const currency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
const dateLabel = (value: string) => format(parseISO(value), 'dd/MM/yyyy', { locale: ptBR });

function categoryIcon(category: MaintenanceCategory) {
  if (category === 'vehicle') return <Car className="h-5 w-5" />;
  if (category === 'residential') return <Home className="h-5 w-5" />;
  return <Wrench className="h-5 w-5" />;
}

function nextReviewStatus(date: string | null) {
  if (!date) return { text: 'Sem próxima revisão', className: 'bg-muted text-muted-foreground' };
  const days = differenceInCalendarDays(parseISO(date), startOfDay(new Date()));
  if (days < 0) return { text: `Atrasada há ${Math.abs(days)} dia(s)`, className: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300' };
  if (days === 0) return { text: 'Vence hoje', className: 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' };
  return { text: `Em ${days} dia(s)`, className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' };
}

export default function Maintenances() {
  const { maintenances, isLoading, totalMaintenanceCost, removeMaintenance } = useMaintenance();
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Maintenance | null>(null);
  const [deleting, setDeleting] = useState<Maintenance | null>(null);
  const today = format(new Date(), 'yyyy-MM-dd');

  const filteredMaintenances = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    return maintenances
      .filter((item) => categoryFilter === 'all' || item.category === categoryFilter)
      .filter((item) => !term || [
        item.title,
        item.reason,
        item.providerName || '',
        item.companyName || '',
        item.notes || '',
      ].join(' ').toLocaleLowerCase('pt-BR').includes(term))
      .sort((a, b) => b.maintenanceDate.localeCompare(a.maintenanceDate));
  }, [maintenances, categoryFilter, search]);

  const activeWarranties = maintenances.filter(
    (item) => item.hasWarranty && item.warrantyUntil && item.warrantyUntil >= today,
  ).length;
  const upcomingReviews = maintenances.filter(
    (item) => item.nextMaintenanceDate && item.nextMaintenanceDate >= today,
  ).length;
  const overdueReviews = maintenances.filter(
    (item) => item.nextMaintenanceDate && item.nextMaintenanceDate < today,
  ).length;

  const openNewForm = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEditForm = (item: Maintenance) => {
    setEditing(item);
    setFormOpen(true);
  };
  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await removeMaintenance(deleting.id);
      toast.success('Manutenção removida.');
      setDeleting(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro inesperado.';
      console.error('[Maintenances] Erro ao remover manutenção:', error);
      toast.error(`Não foi possível remover: ${message}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-foreground sm:text-2xl">Manutenções</h1>
          <p className="text-sm text-muted-foreground">Veículos, residência e equipamentos em um só lugar.</p>
        </div>
        <Button className="w-full sm:w-auto" onClick={openNewForm}>
          <Plus className="mr-2 h-4 w-4" /> Registrar manutenção
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardContent className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Total investido</p>
          <p className="mt-1 text-xl font-bold text-primary">{currency(totalMaintenanceCost)}</p>
          <p className="mt-1 text-xs text-muted-foreground">{maintenances.length} registro(s)</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Garantias vigentes</p>
          <p className="mt-1 text-xl font-bold text-emerald-600">{activeWarranties}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><CalendarClock className="h-4 w-4 text-amber-600" /> Próximas revisões</p>
          <p className="mt-1 text-xl font-bold text-amber-600">{upcomingReviews}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><CalendarClock className="h-4 w-4 text-red-600" /> Revisões atrasadas</p>
          <p className="mt-1 text-xl font-bold text-red-600">{overdueReviews}</p>
        </CardContent></Card>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_220px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" placeholder="Buscar item, motivo, prestador ou empresa..." />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger><SelectValue placeholder="Categoria" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as categorias</SelectItem>
              <SelectItem value="vehicle">Veicular</SelectItem>
              <SelectItem value="residential">Residencial</SelectItem>
              <SelectItem value="other">Outros / Equipamentos</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {isLoading ? (
        <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">Carregando manutenções...</CardContent></Card>
      ) : filteredMaintenances.length === 0 ? (
        <Card><CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <Wrench className="h-9 w-9 text-muted-foreground/50" />
          <p className="font-medium">{maintenances.length ? 'Nenhuma manutenção encontrada com esses filtros.' : 'Nenhuma manutenção registrada.'}</p>
          {!maintenances.length && <Button variant="outline" onClick={openNewForm}><Plus className="mr-2 h-4 w-4" /> Registrar primeira manutenção</Button>}
        </CardContent></Card>
      ) : (
        <div className="grid gap-3">
          {filteredMaintenances.map((item) => {
            const review = nextReviewStatus(item.nextMaintenanceDate);
            const warrantyActive = item.hasWarranty && item.warrantyUntil && item.warrantyUntil >= today;
            return (
              <Card key={item.id} className="overflow-hidden">
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
                  <div className="flex min-w-0 gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      {categoryIcon(item.category)}
                    </div>
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-semibold text-foreground">{item.title}</h2>
                        <Badge variant="outline">{categoryLabels[item.category]}</Badge>
                        <Badge variant="secondary">{typeLabels[item.maintenanceType]}</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{item.reason}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>Realizada / agendada: {dateLabel(item.maintenanceDate)}</span>
                        {item.providerName && <span>Prestador: {item.providerName}</span>}
                        {item.companyName && <span>Empresa: {item.companyName}</span>}
                        {item.providerContact && <span>Contato: {item.providerContact}</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Badge className={review.className}>{review.text}</Badge>
                        {item.nextMaintenanceDate && <Badge variant="outline">Próxima: {dateLabel(item.nextMaintenanceDate)}</Badge>}
                        {warrantyActive && item.warrantyUntil && (
                          <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                            Garantia até {dateLabel(item.warrantyUntil)}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-muted-foreground">Total</p>
                      <p className="text-lg font-bold text-primary">{currency(item.totalCost)}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" aria-label="Editar manutenção" onClick={() => openEditForm(item)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" aria-label="Excluir manutenção" className="text-destructive hover:bg-destructive/10" onClick={() => setDeleting(item)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <MaintenanceForm open={formOpen} onOpenChange={setFormOpen} maintenance={editing} />
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir manutenção?</AlertDialogTitle>
            <AlertDialogDescription>
              O registro “{deleting?.title}” será removido permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={handleDelete}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
