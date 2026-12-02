import { useState, useEffect, type FormEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useFinance } from '@/contexts/FinanceContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { User, Shield, Loader2, Bell, Bot, Sparkles, CalendarClock, Mail, Send, Palette, Check, Car, Trash2, Pencil, X } from 'lucide-react';
import UnifiedCategoryManager from '../components/settings/UnifiedCategoryManager';
import EmailSmtpSettings from '@/components/settings/EmailSmtpSettings';
import NotificationAlertsSettings from '@/components/settings/NotificationAlertsSettings';
import DashboardCustomization from '@/components/dashboard/DashboardCustomization';
import DeleteProfileDialog from '@/components/settings/DeleteProfileDialog';
import ChangePasswordForm from '@/components/settings/ChangePasswordForm';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Lock } from 'lucide-react';
import { APP_VERSION, LAST_UPDATE } from '@/config/version';
import { COLOR_PRESETS, getSavedBrandColor, saveBrandColor } from '@/lib/colorTheme';
import { useMaintenance } from '@/contexts/MaintenanceContext';
import { getMaintenanceErrorMessage } from '../../supabase/functions/_shared/maintenanceRules';

interface Profile {
  name: string;
  email: string;
}

export default function Settings() {
  const { user, hasFeatureAccess } = useAuth();
  const { expenses, updateExpense, categories } = useFinance();
  const { vehicles, isVehiclesLoading, addVehicle, updateVehicle, removeVehicle } = useMaintenance();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [alertDays, setAlertDays] = useState('2');
  const [alertEnabled, setAlertEnabled] = useState(true);
  const [alertType, setAlertType] = useState('expenses');
  const [isClassifying, setIsClassifying] = useState(false);
  const canUseAiClassification = hasFeatureAccess('ai_classification');
  const [autoLiquidation, setAutoLiquidation] = useState(false);
  const [notificationEmail, setNotificationEmail] = useState('');
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [sendHour, setSendHour] = useState(8);
  const [sendMinute, setSendMinute] = useState(0);
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [brandColor, setBrandColor] = useState(getSavedBrandColor);
  const [vehicleName, setVehicleName] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [isSavingVehicle, setIsSavingVehicle] = useState(false);
  const [removingVehicleId, setRemovingVehicleId] = useState<string | null>(null);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [editingVehicleName, setEditingVehicleName] = useState('');
  const [editingVehiclePlate, setEditingVehiclePlate] = useState('');
  const [isUpdatingVehicle, setIsUpdatingVehicle] = useState(false);

  const handleBrandColorChange = (color: string) => {
    setBrandColor(saveBrandColor(color));
  };

  const handleAddVehicle = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!vehicleName.trim()) {
      toast.error('Informe a identificação do veículo.');
      return;
    }
    setIsSavingVehicle(true);
    try {
      await addVehicle(vehicleName, vehiclePlate || null);
      setVehicleName('');
      setVehiclePlate('');
      toast.success('Veículo cadastrado.');
    } catch (error) {
      toast.error(`Não foi possível cadastrar o veículo: ${getMaintenanceErrorMessage(error)}`);
    } finally {
      setIsSavingVehicle(false);
    }
  };

  const handleStartEditVehicle = (vehicle: { id: string; name: string; plate?: string | null }) => {
    setEditingVehicleId(vehicle.id);
    setEditingVehicleName(vehicle.name);
    setEditingVehiclePlate(vehicle.plate || '');
  };

  const handleCancelEditVehicle = () => {
    setEditingVehicleId(null);
    setEditingVehicleName('');
    setEditingVehiclePlate('');
  };

  const handleSaveEditVehicle = async (id: string) => {
    if (!editingVehicleName.trim()) {
      toast.error('Informe a identificação do veículo.');
      return;
    }
    setIsUpdatingVehicle(true);
    try {
      await updateVehicle(id, editingVehicleName, editingVehiclePlate || null);
      toast.success('Veículo atualizado.');
      handleCancelEditVehicle();
    } catch (error) {
      toast.error(`Não foi possível atualizar o veículo: ${getMaintenanceErrorMessage(error)}`);
    } finally {
      setIsUpdatingVehicle(false);
    }
  };

  const handleRemoveVehicle = async (id: string) => {
    const vehicle = vehicles.find((item) => item.id === id);
    if (!vehicle || !window.confirm(`Remover ${vehicle.name}? As manutenções serão mantidas sem vínculo com este veículo.`)) {
      return;
    }
    setRemovingVehicleId(id);
    try {
      await removeVehicle(id);
      toast.success('Veículo removido. As manutenções associadas foram preservadas.');
    } catch (error) {
      toast.error(`Não foi possível remover o veículo: ${getMaintenanceErrorMessage(error)}`);
    } finally {
      setRemovingVehicleId(null);
    }
  };

  useEffect(() => {
    if (user?.id) {
      loadProfile();
    }
  }, [user?.id]);

  // Seed category metadata with proper classification/recurrence
  useEffect(() => {
    const CATEGORY_CLASSIFICATIONS: Record<string, { classification: string; recurrence: string }> = {
      'Moradia': { classification: 'essencial', recurrence: 'fixa' },
      'Contas Básicas': { classification: 'essencial', recurrence: 'fixa' },
      'Dependentes': { classification: 'essencial', recurrence: 'fixa' },
      'Pessoal': { classification: 'superfluo', recurrence: 'fixa' },
      'Taxa Administração': { classification: 'essencial', recurrence: 'fixa' },
      'Transporte': { classification: 'essencial', recurrence: 'fixa' },
      'Moradia - Uberaba': { classification: 'essencial', recurrence: 'fixa' },
      'Cartão': { classification: 'superfluo', recurrence: 'variavel' },
      'Chamada de Capital': { classification: 'longo_prazo', recurrence: 'variavel' },
      'Fundo de reserva': { classification: 'longo_prazo', recurrence: 'variavel' },
      'Benfeitorias': { classification: 'essencial', recurrence: 'variavel' },
      'Doações': { classification: 'superfluo', recurrence: 'variavel' },
      'IPTU': { classification: 'essencial', recurrence: 'fixa' },
      'Taxa de Condomínio': { classification: 'essencial', recurrence: 'fixa' },
      'Despesas do Apartamento': { classification: 'essencial', recurrence: 'variavel' },
      'Outros Gastos': { classification: 'superfluo', recurrence: 'variavel' },
    };

    const existing = JSON.parse(localStorage.getItem('category_metadata') || '{}');
    let updated = false;
    for (const [name, meta] of Object.entries(CATEGORY_CLASSIFICATIONS)) {
      if (!existing[name]) {
        existing[name] = meta;
        updated = true;
      }
    }
    if (updated) {
      localStorage.setItem('category_metadata', JSON.stringify(existing));
    }
  }, []);

  useEffect(() => {
    const storedDays = localStorage.getItem('alert_days_before');
    if (storedDays) setAlertDays(storedDays);

    const storedEnabled = localStorage.getItem('alert_enabled');
    if (storedEnabled !== null) setAlertEnabled(storedEnabled === 'true');

    const storedType = localStorage.getItem('alert_type');
    if (storedType) setAlertType(storedType);
  }, []);

  const loadProfile = async () => {
    if (!user?.id) return;

    const { data } = await (supabase
      .from('profiles') as any)
      .select('name, email, auto_liquidation')
      .eq('user_id', user.id)
      .maybeSingle();

    if (data) {
      setProfile(data);
      setAutoLiquidation(data.auto_liquidation || false);
    } else {
      setProfile({
        name: user.user_metadata?.name || user.email?.split('@')[0] || 'Usuário',
        email: user.email || '',
      });
    }

    // Load email notification settings
    const { data: notifSettings } = await (supabase.from('notification_settings') as any)
      .select('notification_email, email_enabled, send_hour, send_minute')
      .eq('user_id', user.id)
      .maybeSingle();

    if (notifSettings) {
      setNotificationEmail(notifSettings.notification_email || user?.email || '');
      setEmailEnabled(notifSettings.email_enabled ?? false);
      setSendHour(notifSettings.send_hour ?? 8);
      setSendMinute(notifSettings.send_minute ?? 0);
    } else {
      setNotificationEmail(user?.email || '');
    }

    setIsLoading(false);
  };

  const handleAutoLiquidationChange = async (checked: boolean) => {
    setAutoLiquidation(checked);
    if (!user?.id) return;
    const { error } = await (supabase.from('profiles') as any)
      .update({ auto_liquidation: checked })
      .eq('user_id', user.id);
    if (error) {
      toast.error('Erro ao salvar preferência');
      setAutoLiquidation(!checked);
    } else {
      toast.success(checked ? 'Baixa automática ativada' : 'Baixa automática desativada');
    }
  };

  const saveAlertSettings = (enabled: boolean, days: string, type: string) => {
    setAlertEnabled(enabled);
    setAlertDays(days);
    setAlertType(type);
    localStorage.setItem('alert_enabled', String(enabled));
    localStorage.setItem('alert_days_before', days);
    localStorage.setItem('alert_type', type);
    toast.success('Preferências de alerta atualizadas');
  };

  const saveEmailSettings = async (
    email: string,
    enabled: boolean,
    hour: number = sendHour,
    minute: number = sendMinute,
  ) => {
    if (!user?.id) return;
    setIsSavingEmail(true);
    try {
      const { data: existing } = await (supabase.from('notification_settings') as any)
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      const payload = { notification_email: email, email_enabled: enabled, send_hour: hour, send_minute: minute };

      if (existing) {
        await (supabase.from('notification_settings') as any)
          .update(payload)
          .eq('user_id', user.id);
      } else {
        await (supabase.from('notification_settings') as any)
          .insert({ user_id: user.id, ...payload });
      }
      setNotificationEmail(email);
      setEmailEnabled(enabled);
      setSendHour(hour);
      setSendMinute(minute);
      toast.success('Configurações de email salvas');
    } catch {
      toast.error('Erro ao salvar configurações de email');
    } finally {
      setIsSavingEmail(false);
    }
  };

  const timeSlots = Array.from({ length: 48 }, (_, i) => {
    const h = Math.floor(i / 2);
    const m = i % 2 === 0 ? 0 : 30;
    return { value: `${h}:${m}`, label: `${String(h).padStart(2, '0')}:${m === 0 ? '00' : '30'}` };
  });

  const handleTimeChange = (value: string) => {
    const [h, m] = value.split(':').map(Number);
    saveEmailSettings(notificationEmail, emailEnabled, h, m);
  };

  const sendTestEmail = async () => {
    if (!user) return;
    setIsSendingTest(true);
    try {
      // Garante que o notification_settings do usuário está salvo antes de acionar o envio
      await saveEmailSettings(notificationEmail, emailEnabled);

      // Chama check-due-expenses que já está deployada e processa usuários com email configurado
      const res = await supabase.functions.invoke('check-due-expenses');

      if (res.error) {
        toast.error(`Erro: ${res.error.message}`);
      } else {
        const emailsSent = res.data?.emailsSent ?? 0;
        if (emailsSent > 0) {
          toast.success(`Email de teste enviado para ${notificationEmail}`);
        } else {
          toast.info('Nenhuma despesa próxima encontrada para enviar. Verifique se há despesas pendentes nos próximos dias.');
        }
      }
    } catch (e: any) {
      toast.error(`Erro ao enviar: ${e.message}`);
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleClassifyExpenses = async () => {
    if (!canUseAiClassification) {
      toast.error('Recurso disponível apenas para planos Premium ou Controle Total');
      return;
    }

    setIsClassifying(true);
    try {
      let updatedCount = 0;

      const updates = expenses.map(async (expense) => {
        if ((expense as any).classificationType && (expense as any).classificationType !== 'variavel') return;

        const category = categories.find(c => c.id === expense.categoryId);
        const catName = category?.name.toLowerCase() || '';

        let newType = 'variavel';

        if (['aluguel', 'condomínio', 'luz', 'água', 'internet', 'saúde', 'educação'].some(k => catName.includes(k))) {
          newType = 'essencial';
        } else if (['lazer', 'restaurante', 'ifood', 'streaming', 'jogos'].some(k => catName.includes(k))) {
          newType = 'superfluo';
        } else if (['investimento', 'poupança', 'reserva'].some(k => catName.includes(k))) {
          newType = 'longo_prazo';
        }

        if (newType !== 'variavel') {
          updatedCount++;
          await updateExpense(expense.id, { classificationType: newType } as any);
        }
      });

      await Promise.all(updates);
      toast.success(`${updatedCount} despesas reclassificadas com Inteligência Artificial!`);
    } catch (_error) {
      toast.error('Erro ao classificar despesas');
    } finally {
      setIsClassifying(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Configurações</h1>
        <p className="text-muted-foreground">Gerencie suas preferências</p>
      </div>

      {/* Profile Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="w-5 h-5 text-primary" />
            Perfil
          </CardTitle>
          <CardDescription>Informações da sua conta</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label>Nome</Label>
                <Input value={profile?.name || ''} disabled className="bg-muted" />
              </div>
              <div className="space-y-2">
                <Label>E-mail</Label>
                <Input value={profile?.email || ''} disabled className="bg-muted" />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Car className="h-5 w-5 text-primary" />
            Veículos
          </CardTitle>
          <CardDescription>Cadastre veículos para vinculá-los aos registros de manutenção.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleAddVehicle} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <div className="space-y-2">
              <Label htmlFor="maintenance-vehicle-name">Identificação *</Label>
              <Input
                id="maintenance-vehicle-name"
                value={vehicleName}
                onChange={(event) => setVehicleName(event.target.value)}
                placeholder="Ex.: Toyota Corolla 2022"
                maxLength={120}
                required
                disabled={isVehiclesLoading || isSavingVehicle}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="maintenance-vehicle-plate">Placa (opcional)</Label>
              <Input
                id="maintenance-vehicle-plate"
                value={vehiclePlate}
                onChange={(event) => setVehiclePlate(event.target.value)}
                placeholder="ABC1D23"
                maxLength={12}
                disabled={isVehiclesLoading || isSavingVehicle}
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={isSavingVehicle || isVehiclesLoading}>
                {isSavingVehicle && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Cadastrar veículo
              </Button>
            </div>
          </form>

          {isVehiclesLoading ? (
            <div className="flex justify-center py-3">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : vehicles.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum veículo cadastrado.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {vehicles.map((vehicle) => {
                const isEditing = editingVehicleId === vehicle.id;
                return (
                  <li key={vehicle.id} className="flex items-center gap-3 px-3 py-2">
                    {isEditing ? (
                      <>
                        <div className="grid flex-1 gap-2 sm:grid-cols-2">
                          <Input
                            value={editingVehicleName}
                            onChange={(e) => setEditingVehicleName(e.target.value)}
                            placeholder="Identificação *"
                            maxLength={120}
                            disabled={isUpdatingVehicle}
                            aria-label="Editar identificação do veículo"
                          />
                          <Input
                            value={editingVehiclePlate}
                            onChange={(e) => setEditingVehiclePlate(e.target.value)}
                            placeholder="Placa (opcional)"
                            maxLength={12}
                            disabled={isUpdatingVehicle}
                            aria-label="Editar placa do veículo"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Salvar ${vehicle.name}`}
                            onClick={() => handleSaveEditVehicle(vehicle.id)}
                            disabled={isUpdatingVehicle}
                          >
                            {isUpdatingVehicle
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : <Check className="h-4 w-4 text-emerald-600" />}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Cancelar edição"
                            onClick={handleCancelEditVehicle}
                            disabled={isUpdatingVehicle}
                          >
                            <X className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{vehicle.name}</p>
                          {vehicle.plate && <p className="text-xs text-muted-foreground">{vehicle.plate}</p>}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar ${vehicle.name}`}
                            onClick={() => handleStartEditVehicle(vehicle)}
                            disabled={isVehiclesLoading || removingVehicleId === vehicle.id}
                          >
                            <Pencil className="h-4 w-4 text-muted-foreground" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remover ${vehicle.name}`}
                            onClick={() => handleRemoveVehicle(vehicle.id)}
                            disabled={isVehiclesLoading || removingVehicleId === vehicle.id}
                          >
                            {removingVehicleId === vehicle.id
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : <Trash2 className="h-4 w-4 text-destructive" />}
                          </Button>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" />
            Cor do site
          </CardTitle>
          <CardDescription>Escolha uma cor para aplicar em toda a interface. A preferência fica salva neste computador.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {COLOR_PRESETS.map((preset) => {
              const selected = brandColor.toLowerCase() === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  aria-label={`Usar tema ${preset.name}`}
                  aria-pressed={selected}
                  title={preset.name}
                  onClick={() => handleBrandColorChange(preset.value)}
                  className={cn(
                    'flex min-h-10 items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors',
                    selected ? 'border-primary bg-primary/5 text-foreground' : 'border-border hover:bg-muted',
                  )}
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full" style={{ backgroundColor: preset.value }}>
                    {selected && <Check className="h-3 w-3 text-white" />}
                  </span>
                  {preset.name}
                </button>
              );
            })}
            <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm transition-colors hover:bg-muted">
              <input
                type="color"
                value={brandColor}
                aria-label="Escolher cor personalizada"
                onChange={(event) => handleBrandColorChange(event.target.value)}
                className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              Personalizada
            </label>
          </div>
          <div className="flex items-center gap-3 rounded-md bg-muted/50 p-3">
            <span className="h-8 w-8 rounded-md" style={{ backgroundColor: brandColor }} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Pré-visualização</p>
              <p className="text-xs text-muted-foreground">A cor escolhida atualiza navegação, botões e destaques.</p>
            </div>
            <Button type="button" size="sm" className="bg-primary text-primary-foreground">Ação principal</Button>
          </div>
        </CardContent>
      </Card>

      {/* Unified Categories Manager */}
      <UnifiedCategoryManager />

      {/* AI Intelligence */}
      <Card className={cn(
        'border-indigo-200 dark:border-indigo-800 bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-950/20 dark:to-background',
        !canUseAiClassification && 'opacity-50',
      )}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-indigo-700 dark:text-indigo-400">
            <Bot className="w-5 h-5" />
            Inteligência Financeira
          </CardTitle>
          <CardDescription>Use IA para organizar suas finanças automaticamente</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground max-w-[70%]">
              A IA analisará suas despesas e classificará automaticamente entre Essencial, Supérfluo e Longo Prazo.
            </p>
            <Button onClick={handleClassifyExpenses} disabled={isClassifying || !canUseAiClassification} className="bg-indigo-600 hover:bg-indigo-700 text-white">
              {!canUseAiClassification ? <Lock className="w-4 h-4 mr-2" /> : isClassifying ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Sparkles className="w-4 h-4 mr-2" />}
              Reclassificar com IA
            </Button>
          </div>
          {!canUseAiClassification && (
            <p className="mt-3 text-xs text-muted-foreground">Disponível apenas para planos Premium e Controle Total.</p>
          )}
        </CardContent>
      </Card>

      {/* Dashboard Customization */}
      <DashboardCustomization />

      {/* Smart Notifications */}
      <Card className="border-amber-200 dark:border-amber-900/40 bg-gradient-to-br from-amber-50/60 to-white dark:from-amber-950/20 dark:to-background">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <Bell className="w-5 h-5" />
                Notificações Inteligentes
              </CardTitle>
              <CardDescription className="mt-1">
                Aviso visual no Dashboard sobre contas próximas do vencimento. Não envia e-mails.
              </CardDescription>
            </div>
            <Switch
              checked={alertEnabled}
              onCheckedChange={(c) => saveAlertSettings(c, alertDays, alertType)}
            />
          </div>
        </CardHeader>

        {alertEnabled && (
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Alertar sobre
                </Label>
                <Select
                  value={alertType}
                  onValueChange={(v) => saveAlertSettings(alertEnabled, alertDays, v)}
                >
                  <SelectTrigger className="bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="expenses">Apenas Despesas</SelectItem>
                    <SelectItem value="incomes">Apenas Receitas</SelectItem>
                    <SelectItem value="both">Despesas e Receitas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Antecedência
                </Label>
                <div className="relative">
                  <Input
                    type="number"
                    min="0"
                    max="30"
                    value={alertDays}
                    onChange={(e) => saveAlertSettings(alertEnabled, e.target.value, alertType)}
                    className="bg-background pr-14"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    dias
                  </span>
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Bell className="w-3 h-3" />
              Você será avisado no Dashboard com até <strong>{alertDays}</strong> dia(s) de antecedência.
            </p>
          </CardContent>
        )}
      </Card>

      {/* Email alerts (conteúdo + frequência) */}
      <NotificationAlertsSettings />

      {/* Auto-liquidation */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-primary" />
            Agendamentos
          </CardTitle>
          <CardDescription>Configure o comportamento dos agendamentos</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
            <div className="space-y-0.5">
              <Label className="text-base">Baixa Automática</Label>
              <p className="text-sm text-muted-foreground">
                Quando ativada, despesas e receitas agendadas serão efetivadas automaticamente na data do agendamento. Caso contrário, a efetivação será manual.
              </p>
            </div>
            <Switch checked={autoLiquidation} onCheckedChange={handleAutoLiquidationChange} />
          </div>
        </CardContent>
      </Card>

      {/* Email SMTP */}
      <EmailSmtpSettings />

      {/* Security */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            Segurança
          </CardTitle>
          <CardDescription>
            Opções de segurança da conta
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ChangePasswordForm />

          <div className="border-t pt-4">
            <h4 className="font-medium text-destructive mb-2">Zona de Perigo</h4>
            <DeleteProfileDialog />
          </div>
        </CardContent>
      </Card>

      <div className="pt-1 text-center text-[10px] text-slate-400">
        v{APP_VERSION} • {LAST_UPDATE}
      </div>
    </div>
  );
}
