import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { CalendarClock, Car, Hammer, Plus, ShieldCheck, Trash2, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMaintenance } from '@/contexts/MaintenanceContext';
import type { Maintenance, MaintenanceCategory, MaintenanceInput, MaintenanceItem, MaintenanceItemType, MaintenanceType } from '@/types/maintenance';
import {
  addDaysToIsoDate,
  addMonthsToIsoDate,
  calculateMaintenanceItemTotal,
  getMaintenanceErrorMessage,
  parseMaintenanceQuantity,
  removeEmptyMaintenanceItems,
  summarizeMaintenanceItems,
  validateMaintenanceItems,
} from '../../../supabase/functions/_shared/maintenanceRules';
import { Button } from '@/components/ui/button';
import { CalculatorPopover } from '@/components/ui/calculator-popover';
import { DateInputBR } from '@/components/ui/date-input-br';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

interface MaintenanceFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  maintenance?: Maintenance | null;
  renewalFrom?: Maintenance | null;
}

const todayIso = () => format(new Date(), 'yyyy-MM-dd');
const parseMoney = (value: string) => Number(value.replace(/\D/g, '') || 0) / 100;
const formatMoneyInput = (value: string) => {
  const amount = parseMoney(value);
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amount);
};
const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

interface MaintenanceItemDraft {
  id: string;
  description: string;
  type: MaintenanceItemType;
  quantity: string;
  unitPrice: string;
}

const makeMaintenanceItemDraft = (item?: MaintenanceItem): MaintenanceItemDraft => ({
  id: item?.id || crypto.randomUUID(),
  description: item?.description || '',
  type: item?.type || 'parts',
  quantity: item?.quantity.toString() || '1',
  unitPrice: formatMoneyInput(item ? String(Math.round(item.unitPrice * 100)) : ''),
});

const calculateItemDraftTotal = (item: MaintenanceItemDraft) => {
  try {
    return calculateMaintenanceItemTotal(parseMaintenanceQuantity(item.quantity), parseMoney(item.unitPrice));
  } catch {
    return 0;
  }
};

function formatContact(value: string) {
  if (value.includes('@')) return value;
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length < 3) return digits;
  if (digits.length < 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export default function MaintenanceForm({
  open,
  onOpenChange,
  maintenance,
  renewalFrom,
}: MaintenanceFormProps) {
  const { addMaintenance, updateMaintenance, renewMaintenance, vehicles, isVehiclesLoading } = useMaintenance();
  const [category, setCategory] = useState<MaintenanceCategory>('vehicle');
  const [maintenanceType, setMaintenanceType] = useState<MaintenanceType>('preventive');
  const [title, setTitle] = useState('');
  const [reason, setReason] = useState('');
  const [maintenanceDate, setMaintenanceDate] = useState(todayIso());
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [items, setItems] = useState<MaintenanceItemDraft[]>([makeMaintenanceItemDraft()]);
  const [hasWarranty, setHasWarranty] = useState(false);
  const [warrantyMonths, setWarrantyMonths] = useState('');
  const [warrantyUntil, setWarrantyUntil] = useState('');
  const [warrantyUntilEdited, setWarrantyUntilEdited] = useState(false);
  const [providerName, setProviderName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [providerContact, setProviderContact] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceIntervalDays, setRecurrenceIntervalDays] = useState('180');
  const [nextMaintenanceDate, setNextMaintenanceDate] = useState('');
  const [nextDateEdited, setNextDateEdited] = useState(false);
  const [notifyNext, setNotifyNext] = useState(false);
  const [notifyDaysBefore, setNotifyDaysBefore] = useState('7');
  const [showOnDashboard, setShowOnDashboard] = useState(true);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const source = maintenance || renewalFrom;
    const isRenewal = Boolean(renewalFrom);
    if (!source) {
      setCategory('vehicle');
      setMaintenanceType('preventive');
      setTitle('');
      setReason('');
      setMaintenanceDate(todayIso());
      setVehicleId(null);
      setItems([makeMaintenanceItemDraft()]);
      setHasWarranty(false);
      setWarrantyMonths('');
      setWarrantyUntil('');
      setWarrantyUntilEdited(false);
      setProviderName('');
      setCompanyName('');
      setProviderContact('');
      setIsRecurring(false);
      setRecurrenceIntervalDays('180');
      setNextMaintenanceDate('');
      setNextDateEdited(false);
      setNotifyNext(false);
      setNotifyDaysBefore('7');
      setShowOnDashboard(true);
      setNotes('');
      return;
    }

    setCategory(source.category);
    setVehicleId(source.vehicleId);
    setMaintenanceType(source.maintenanceType);
    setTitle(source.title);
    setReason(source.reason);
    setMaintenanceDate(isRenewal ? todayIso() : source.maintenanceDate);
    if (isRenewal) {
      setItems([makeMaintenanceItemDraft()]);
    } else if (source.items.length > 0) {
      setItems(source.items.map(makeMaintenanceItemDraft));
    } else {
      setItems([makeMaintenanceItemDraft()]);
    }
    setHasWarranty(source.hasWarranty);
    setWarrantyMonths(source.warrantyMonths?.toString() || '');
    setWarrantyUntil(isRenewal ? '' : source.warrantyUntil || '');
    setWarrantyUntilEdited(!isRenewal && Boolean(source.warrantyUntil));
    setProviderName(source.providerName || '');
    setCompanyName(source.companyName || '');
    setProviderContact(source.providerContact || '');
    setIsRecurring(source.isRecurring);
    setRecurrenceIntervalDays(source.recurrenceIntervalDays?.toString() || '180');
    setNextMaintenanceDate(isRenewal ? '' : source.nextMaintenanceDate || '');
    setNextDateEdited(!isRenewal && Boolean(source.nextMaintenanceDate));
    setNotifyNext(source.notifyNext);
    setNotifyDaysBefore(source.notifyDaysBefore.toString());
    setShowOnDashboard(source.showOnDashboard);
    setNotes(source.notes || '');
  }, [open, maintenance, renewalFrom]);

  useEffect(() => {
    const months = Number(warrantyMonths);
    if (!hasWarranty || warrantyUntilEdited || !maintenanceDate || !Number.isInteger(months) || months <= 0) return;
    setWarrantyUntil(addMonthsToIsoDate(maintenanceDate, months));
  }, [hasWarranty, maintenanceDate, warrantyMonths, warrantyUntilEdited]);

  useEffect(() => {
    const days = Number(recurrenceIntervalDays);
    if (!isRecurring || nextDateEdited || !maintenanceDate || !Number.isInteger(days) || days <= 0) return;
    setNextMaintenanceDate(addDaysToIsoDate(maintenanceDate, days));
  }, [isRecurring, maintenanceDate, recurrenceIntervalDays, nextDateEdited]);

  const itemDrafts = useMemo(() => items.map((item) => ({
    id: item.id,
    description: item.description,
    type: item.type,
    quantity: parseMaintenanceQuantity(item.quantity),
    unitPrice: parseMoney(item.unitPrice),
  })), [items]);

  const activeItems = useMemo(
    () => removeEmptyMaintenanceItems(itemDrafts),
    [itemDrafts],
  );

  const costSummary = useMemo(() => {
    try {
      validateMaintenanceItems(activeItems);
      return summarizeMaintenanceItems(activeItems);
    } catch {
      return { partsCost: 0, productsCost: 0, servicesCost: 0, totalCost: 0 };
    }
  }, [activeItems]);

  const updateMaintenanceItem = (
    id: string,
    field: 'description' | 'type' | 'quantity' | 'unitPrice',
    value: string,
  ) => {
    setItems((current) => current.map((item) => {
      if (item.id !== id) return item;
      if (field === 'unitPrice') return { ...item, unitPrice: formatMoneyInput(value) };
      if (field === 'type') return { ...item, type: value as MaintenanceItemType };
      return { ...item, [field]: value };
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !reason.trim() || !maintenanceDate) {
      toast.error('Preencha título, motivo e data da manutenção.');
      return;
    }
    if (hasWarranty && !warrantyMonths && !warrantyUntil) {
      toast.error('Informe o prazo ou a data final da garantia.');
      return;
    }
    if (hasWarranty && warrantyMonths && (!Number.isInteger(Number(warrantyMonths)) || Number(warrantyMonths) <= 0)) {
      toast.error('Informe um prazo de garantia em meses inteiros.');
      return;
    }
    const interval = Number(recurrenceIntervalDays);
    if (isRecurring && (!Number.isInteger(interval) || interval <= 0 || !nextMaintenanceDate)) {
      toast.error('Informe um intervalo e a data da próxima manutenção.');
      return;
    }
    const notifyDays = Number(notifyDaysBefore);
    if (isRecurring && notifyNext && (!Number.isInteger(notifyDays) || notifyDays < 0)) {
      toast.error('Informe uma antecedência válida para a notificação.');
      return;
    }

    try {
      validateMaintenanceItems(activeItems);
    } catch (error) {
      const message = getMaintenanceErrorMessage(error);
      toast.error(message.includes('description')
        ? 'Informe a descrição de cada item que possui custo.'
        : 'Informe uma quantidade maior que zero e um preço unitário válido.');
      return;
    }

    const normalizedItems = activeItems.map((item) => ({
      id: item.id,
      description: item.description.trim(),
      type: item.type,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: calculateMaintenanceItemTotal(item.quantity, item.unitPrice),
    }));
    const summary = summarizeMaintenanceItems(normalizedItems);

    const input: MaintenanceInput = {
      category,
      maintenanceType,
      title: title.trim(),
      reason: reason.trim(),
      maintenanceDate,
      vehicleId: category === 'vehicle' ? vehicleId : null,
      items: normalizedItems,
      partsCost: summary.partsCost,
      productsCost: summary.productsCost,
      servicesCost: summary.servicesCost,
      totalCost: summary.totalCost,
      hasWarranty,
      warrantyMonths: hasWarranty && warrantyMonths ? Number(warrantyMonths) : null,
      warrantyUntil: hasWarranty ? warrantyUntil || null : null,
      providerName: providerName.trim() || null,
      companyName: companyName.trim() || null,
      providerContact: providerContact.trim() || null,
      isRecurring,
      recurrenceIntervalDays: isRecurring ? interval : null,
      nextMaintenanceDate: isRecurring ? nextMaintenanceDate : null,
      notifyNext: isRecurring && notifyNext,
      notifyDaysBefore: isRecurring && notifyNext ? notifyDays : 7,
      showOnDashboard: isRecurring && showOnDashboard,
      notes: notes.trim() || null,
    };

    setIsSubmitting(true);
    try {
      if (renewalFrom) {
        await renewMaintenance(renewalFrom.id, input);
        toast.success('Manutenção renovada; o histórico anterior foi preservado.');
      } else if (maintenance) {
        await updateMaintenance(maintenance.id, input);
        toast.success('Manutenção atualizada.');
      } else {
        await addMaintenance(input);
        toast.success('Manutenção registrada.');
      }
      onOpenChange(false);
    } catch (error) {
      const message = getMaintenanceErrorMessage(error);
      console.error('[MaintenanceForm] Erro ao salvar manutenção:', error);
      toast.error(`Não foi possível salvar a manutenção: ${message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const sectionTitle = (Icon: typeof Wrench, label: string) => (
    <div className="flex items-center gap-2 pt-2">
      <Icon className="h-4 w-4 text-primary" />
      <span className="text-[11px] font-bold uppercase tracking-wider text-primary">{label}</span>
      <div className="h-px flex-1 bg-border/60" />
    </div>
  );
  const fieldClass = 'h-10 rounded-xl border-border/60 bg-muted/30';
  const labelClass = 'text-xs font-semibold uppercase tracking-wider text-muted-foreground';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[95vh] w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-card p-0 shadow-xl sm:max-w-3xl">
        <DialogHeader className="border-b bg-gradient-to-r from-primary/5 to-transparent px-5 py-4 pr-12">
          <DialogTitle className="text-lg font-bold">
            {renewalFrom ? 'Concluir / Renovar manutenção' : maintenance ? 'Editar manutenção' : 'Nova manutenção'}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {renewalFrom ? 'Um novo registro será criado sem apagar o histórico anterior.' : 'Registre os detalhes, custos e próximos alertas.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="form-scrollbar flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
            {sectionTitle(Car, 'Identificação')}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className={labelClass}>Categoria *</Label>
                <Select value={category} onValueChange={(value) => {
                  const nextCategory = value as MaintenanceCategory;
                  setCategory(nextCategory);
                  if (nextCategory !== 'vehicle') setVehicleId(null);
                }}>
                  <SelectTrigger className={fieldClass}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vehicle">Veicular</SelectItem>
                    <SelectItem value="residential">Residencial</SelectItem>
                    <SelectItem value="other">Outros / Equipamentos</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {category === 'vehicle' && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className={labelClass}>Veículo (opcional)</Label>
                  <Select
                    value={vehicleId || 'unlinked'}
                    onValueChange={(value) => setVehicleId(value === 'unlinked' ? null : value)}
                    disabled={isVehiclesLoading}
                  >
                    <SelectTrigger className={fieldClass}><SelectValue placeholder="Selecione um veículo" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unlinked">Sem vínculo</SelectItem>
                      {vehicles.map((vehicle) => (
                        <SelectItem key={vehicle.id} value={vehicle.id}>
                          {vehicle.name}{vehicle.plate ? ` · ${vehicle.plate}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {vehicles.length === 0 && !isVehiclesLoading && (
                    <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                      Ainda não há veículos cadastrados.
                      <Button type="button" variant="link" size="sm" className="h-auto p-0" asChild>
                        <Link to="/settings">Cadastre em Configurações</Link>
                      </Button>
                    </p>
                  )}
                </div>
              )}
              <div className="space-y-1.5">
                <Label className={labelClass}>Tipo *</Label>
                <Select value={maintenanceType} onValueChange={(value) => setMaintenanceType(value as MaintenanceType)}>
                  <SelectTrigger className={fieldClass}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="preventive">Preventiva</SelectItem>
                    <SelectItem value="corrective">Corretiva</SelectItem>
                    <SelectItem value="inspection">Revisão / Vistoria</SelectItem>
                    <SelectItem value="upgrade">Melhoria / Upgrade</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className={labelClass}>Título / item *</Label>
                <Input value={title} onChange={(event) => setTitle(event.target.value)} className={fieldClass} placeholder="Ex.: Revisão 20.000 km" maxLength={120} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className={labelClass}>Motivo da manutenção *</Label>
                <Input value={reason} onChange={(event) => setReason(event.target.value)} className={fieldClass} placeholder="Ex.: revisão preventiva do veículo" maxLength={300} />
              </div>
              <div className="space-y-1.5">
                <Label className={labelClass}>Data realizada / agendada *</Label>
                <DateInputBR
                  value={maintenanceDate}
                  onChange={(value) => {
                    setMaintenanceDate(value);
                    setWarrantyUntilEdited(false);
                    setNextDateEdited(false);
                  }}
                  className={fieldClass}
                />
              </div>
            </div>

            {sectionTitle(Hammer, 'Custos')}
            <div className="overflow-x-auto rounded-xl border border-border/60">
              <table className="w-full min-w-[780px] text-sm">
                <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left">Descrição *</th>
                    <th className="w-36 px-2 py-2 text-left">Tipo do item</th>
                    <th className="w-24 px-2 py-2 text-right">Quantidade</th>
                    <th className="w-40 px-2 py-2 text-right">Preço unitário (R$)</th>
                    <th className="w-32 px-2 py-2 text-right">Subtotal (R$)</th>
                    <th className="w-12 px-2 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const lineTotal = calculateItemDraftTotal(item);
                    return (
                      <tr key={item.id} className="border-t border-border/50">
                        <td className="px-3 py-2">
                          <Input
                            value={item.description}
                            onChange={(event) => updateMaintenanceItem(item.id, 'description', event.target.value)}
                            className="h-9"
                            placeholder="Ex.: Óleo do motor"
                            maxLength={300}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <Select
                            value={item.type}
                            onValueChange={(value) => updateMaintenanceItem(item.id, 'type', value)}
                          >
                            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="parts">Peça</SelectItem>
                              <SelectItem value="products">Produto / Insumo</SelectItem>
                              <SelectItem value="services">Serviço / Mão de Obra</SelectItem>
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-2 py-2">
                          <Input
                            inputMode="decimal"
                            value={item.quantity}
                            onChange={(event) => updateMaintenanceItem(item.id, 'quantity', event.target.value)}
                            className="h-9 text-right"
                            placeholder="1"
                            aria-label="Quantidade"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex items-center gap-1">
                            <Input
                              inputMode="decimal"
                              value={item.unitPrice}
                              onChange={(event) => updateMaintenanceItem(item.id, 'unitPrice', event.target.value)}
                              className="h-9 text-right font-semibold"
                              placeholder="R$ 0,00"
                              aria-label="Preço unitário"
                            />
                            <CalculatorPopover
                              currentValue={item.unitPrice}
                              onConfirm={(value) => updateMaintenanceItem(item.id, 'unitPrice', value)}
                            />
                          </div>
                        </td>
                        <td className="px-2 py-2 text-right font-semibold text-foreground">{formatCurrency(lineTotal)}</td>
                        <td className="px-2 py-2 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Remover linha"
                            className="h-8 w-8 text-destructive hover:bg-destructive/10"
                            onClick={() => setItems((current) => current.length === 1
                              ? [makeMaintenanceItemDraft()]
                              : current.filter((currentItem) => currentItem.id !== item.id))}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setItems((current) => [...current, makeMaintenanceItemDraft()])}
            >
              <Plus className="mr-2 h-4 w-4" /> Adicionar item
            </Button>
            <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
              <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-3 sm:gap-6">
                <span>Peças: <strong className="text-foreground">{formatCurrency(costSummary.partsCost)}</strong></span>
                <span>Produtos: <strong className="text-foreground">{formatCurrency(costSummary.productsCost)}</strong></span>
                <span>Serviços: <strong className="text-foreground">{formatCurrency(costSummary.servicesCost)}</strong></span>
              </div>
              <span className="ml-4 text-right text-lg font-bold text-primary">
                <span className="block text-xs font-semibold uppercase tracking-wider">Total Geral</span>
                {formatCurrency(costSummary.totalCost)}
              </span>
            </div>

            {sectionTitle(ShieldCheck, 'Garantia & prestador')}
            <div className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/20 p-3">
              <Label htmlFor="maintenance-warranty" className="font-medium">Possui garantia?</Label>
              <Switch
                id="maintenance-warranty"
                checked={hasWarranty}
                onCheckedChange={(checked) => {
                  setHasWarranty(checked);
                  if (checked) setWarrantyUntilEdited(false);
                }}
              />
            </div>
            {hasWarranty && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className={labelClass}>Prazo (meses)</Label>
                  <Input type="number" min="1" value={warrantyMonths} onChange={(event) => { setWarrantyMonths(event.target.value); setWarrantyUntilEdited(false); }} className={fieldClass} placeholder="Ex.: 12" />
                </div>
                <div className="space-y-1.5">
                  <Label className={labelClass}>Garantia até</Label>
                  <DateInputBR value={warrantyUntil} onChange={(value) => { setWarrantyUntil(value); setWarrantyUntilEdited(true); }} className={fieldClass} />
                </div>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className={labelClass}>Prestador</Label>
                <Input value={providerName} onChange={(event) => setProviderName(event.target.value)} className={fieldClass} placeholder="Nome do técnico" maxLength={120} />
              </div>
              <div className="space-y-1.5">
                <Label className={labelClass}>Empresa</Label>
                <Input value={companyName} onChange={(event) => setCompanyName(event.target.value)} className={fieldClass} placeholder="Oficina / empresa" maxLength={120} />
              </div>
              <div className="space-y-1.5">
                <Label className={labelClass}>Contato</Label>
                <Input value={providerContact} onChange={(event) => setProviderContact(formatContact(event.target.value))} className={fieldClass} placeholder="(11) 99999-9999 ou e-mail" maxLength={120} />
              </div>
            </div>

            {sectionTitle(CalendarClock, 'Recorrência & alertas')}
            <div className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/20 p-3">
              <Label htmlFor="maintenance-recurring" className="font-medium">Manutenção recorrente?</Label>
              <Switch id="maintenance-recurring" checked={isRecurring} onCheckedChange={(checked) => { setIsRecurring(checked); if (checked && !recurrenceIntervalDays) setRecurrenceIntervalDays('180'); }} />
            </div>
            {isRecurring && (
              <div className="space-y-4 rounded-xl border border-border/60 p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className={labelClass}>Repetir a cada (dias)</Label>
                    <Input type="number" min="1" value={recurrenceIntervalDays} onChange={(event) => { setRecurrenceIntervalDays(event.target.value); setNextDateEdited(false); }} className={fieldClass} placeholder="180" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={labelClass}>Próxima manutenção</Label>
                    <DateInputBR value={nextMaintenanceDate} onChange={(value) => { setNextMaintenanceDate(value); setNextDateEdited(true); }} className={fieldClass} />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/30 p-3">
                  <div>
                    <Label htmlFor="maintenance-notify" className="font-medium">Notificar sobre a próxima manutenção?</Label>
                    <p className="mt-1 text-xs text-muted-foreground">O aviso será enviado por e-mail conforme as preferências configuradas.</p>
                  </div>
                  <Switch id="maintenance-notify" checked={notifyNext} onCheckedChange={setNotifyNext} />
                </div>
                {notifyNext && (
                  <div className="space-y-1.5">
                    <Label className={labelClass}>Antecedência (dias)</Label>
                    <Input type="number" min="0" value={notifyDaysBefore} onChange={(event) => setNotifyDaysBefore(event.target.value)} className={fieldClass} placeholder="7" />
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/30 p-3">
                  <div>
                    <Label htmlFor="maintenance-dashboard" className="font-medium">Exibir alerta no Dashboard ao entrar no sistema?</Label>
                    <p className="mt-1 text-xs text-muted-foreground">Inclui revisões dentro do prazo e atrasadas.</p>
                  </div>
                  <Switch id="maintenance-dashboard" checked={showOnDashboard} onCheckedChange={setShowOnDashboard} />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className={labelClass}>Observações</Label>
              <Input value={notes} onChange={(event) => setNotes(event.target.value)} className={fieldClass} placeholder="Detalhes adicionais" maxLength={1000} />
            </div>
          </div>
          <DialogFooter className="border-t bg-card px-4 py-3 sm:px-6">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Salvando...' : renewalFrom ? 'Concluir e renovar' : maintenance ? 'Salvar alterações' : 'Registrar manutenção'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
